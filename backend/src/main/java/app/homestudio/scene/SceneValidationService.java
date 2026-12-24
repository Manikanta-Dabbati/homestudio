package app.homestudio.scene;

import app.homestudio.common.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.networknt.schema.JsonSchema;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SpecVersion;
import com.networknt.schema.ValidationMessage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class SceneValidationService {
    public static final int SUPPORTED_SCHEMA_VERSION = 1;

    private final ObjectMapper objectMapper;
    private final JsonSchema jsonSchema;
    private final int maxSceneBytes;

    public SceneValidationService(
            ObjectMapper objectMapper,
            @Value("${homestudio.max-scene-bytes:10485760}") int maxSceneBytes
    ) throws IOException {
        this.objectMapper = objectMapper;
        this.maxSceneBytes = maxSceneBytes;
        ClassPathResource res = new ClassPathResource("scene.schema.json");
        try (InputStream is = res.getInputStream()) {
            JsonNode schemaNode = objectMapper.readTree(is);
            JsonSchemaFactory factory = JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012);
            this.jsonSchema = factory.getSchema(schemaNode);
        }
    }

    public record ValidatedScene(String serializedJson, int schemaVersion, int floorCount) {}

    public ValidatedScene validate(JsonNode sceneNode) {
        if (sceneNode == null || !sceneNode.isObject()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Scene payload must be a JSON object.");
        }

        String serialized;
        try {
            serialized = objectMapper.writeValueAsString(sceneNode);
        } catch (IOException e) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Unable to serialize scene JSON.");
        }

        if (serialized.getBytes(StandardCharsets.UTF_8).length > maxSceneBytes) {
            throw new ApiException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "Scene payload exceeds maximum permitted size (" + maxSceneBytes + " bytes)."
            );
        }

        JsonNode versionNode = sceneNode.get("schemaVersion");
        if (versionNode == null || !versionNode.isInt() || versionNode.intValue() != SUPPORTED_SCHEMA_VERSION) {
            throw new ApiException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "Unsupported schemaVersion; expected " + SUPPORTED_SCHEMA_VERSION + ".",
                    List.of(new ApiException.ValidationIssue("schemaVersion", "Must equal " + SUPPORTED_SCHEMA_VERSION))
            );
        }

        Set<ValidationMessage> schemaErrors = jsonSchema.validate(sceneNode);
        if (!schemaErrors.isEmpty()) {
            List<ApiException.ValidationIssue> issues = schemaErrors.stream()
                    .limit(20)
                    .map(m -> new ApiException.ValidationIssue(m.getInstanceLocation().toString(), m.getMessage()))
                    .toList();
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Scene failed JSON schema validation.", issues);
        }

        List<ApiException.ValidationIssue> integrityIssues = checkIntegrity(sceneNode);
        if (!integrityIssues.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Scene failed integrity checks.", integrityIssues);
        }

        int floorCount = sceneNode.path("floors").size();
        return new ValidatedScene(serialized, SUPPORTED_SCHEMA_VERSION, floorCount);
    }

    private List<ApiException.ValidationIssue> checkIntegrity(JsonNode scene) {
        List<ApiException.ValidationIssue> issues = new ArrayList<>();
        Set<String> seenIds = new HashSet<>();

        registerId(seenIds, issues, scene.path("id").asText(""), "id");

        Set<String> materialIds = new HashSet<>();
        JsonNode materials = scene.path("materials");
        if (materials.isObject()) {
            materials.fieldNames().forEachRemaining(key -> {
                materialIds.add(key);
                String matId = materials.path(key).path("id").asText("");
                if (!key.equals(matId)) {
                    issues.add(new ApiException.ValidationIssue("materials." + key + ".id", "Key must match material id."));
                }
            });
        }

        checkMaterial(materialIds, issues, scene.path("plot").path("terrainMaterialId").asText(""), "plot.terrainMaterialId");

        Map<String, Integer> floorIndexById = new HashMap<>();
        Set<Integer> seenFloorIndices = new HashSet<>();
        JsonNode floors = scene.path("floors");
        for (int i = 0; i < floors.size(); i++) {
            JsonNode f = floors.get(i);
            String id = f.path("id").asText("");
            int idx = f.path("index").asInt(-1);
            registerId(seenIds, issues, id, "floors[" + i + "].id");
            if (!seenFloorIndices.add(idx)) {
                issues.add(new ApiException.ValidationIssue("floors[" + i + "].index", "Duplicate floor index " + idx));
            }
            floorIndexById.put(id, idx);
        }

        Set<String> wallIds = new HashSet<>();
        JsonNode walls = scene.path("walls");
        for (int i = 0; i < walls.size(); i++) {
            JsonNode w = walls.get(i);
            String p = "walls[" + i + "]";
            String id = w.path("id").asText("");
            String fid = w.path("floorId").asText("");
            String kind = w.path("kind").asText("");
            registerId(seenIds, issues, id, p + ".id");
            wallIds.add(id);

            Integer fIdx = floorIndexById.get(fid);
            if (fIdx == null) {
                issues.add(new ApiException.ValidationIssue(p + ".floorId", "Unknown floorId " + fid));
            } else if ("boundary".equals(kind) && fIdx != 0) {
                issues.add(new ApiException.ValidationIssue(p + ".kind", "Boundary walls are only allowed on floor index 0."));
            }

            double dx = w.path("end").path("x").asDouble() - w.path("start").path("x").asDouble();
            double dy = w.path("end").path("y").asDouble() - w.path("start").path("y").asDouble();
            if (Math.hypot(dx, dy) < 0.05) {
                issues.add(new ApiException.ValidationIssue(p, "Wall length must be at least 0.05 m."));
            }

            checkMaterial(materialIds, issues, w.path("leftMaterialId").asText(""), p + ".leftMaterialId");
            checkMaterial(materialIds, issues, w.path("rightMaterialId").asText(""), p + ".rightMaterialId");
        }

        JsonNode openings = scene.path("openings");
        for (int i = 0; i < openings.size(); i++) {
            JsonNode o = openings.get(i);
            String p = "openings[" + i + "]";
            registerId(seenIds, issues, o.path("id").asText(""), p + ".id");
            String wid = o.path("wallId").asText("");
            if (!wallIds.contains(wid)) {
                issues.add(new ApiException.ValidationIssue(p + ".wallId", "Unknown wallId " + wid));
            }
            checkMaterial(materialIds, issues, o.path("frameMaterialId").asText(""), p + ".frameMaterialId");
            checkMaterial(materialIds, issues, o.path("panelMaterialId").asText(""), p + ".panelMaterialId");
        }

        JsonNode rooms = scene.path("rooms");
        for (int i = 0; i < rooms.size(); i++) {
            JsonNode r = rooms.get(i);
            String p = "rooms[" + i + "]";
            registerId(seenIds, issues, r.path("id").asText(""), p + ".id");
            if (!floorIndexById.containsKey(r.path("floorId").asText(""))) {
                issues.add(new ApiException.ValidationIssue(p + ".floorId", "Unknown floorId."));
            }
            checkMaterial(materialIds, issues, r.path("floorMaterialId").asText(""), p + ".floorMaterialId");
            checkMaterial(materialIds, issues, r.path("ceilingMaterialId").asText(""), p + ".ceilingMaterialId");
        }

        JsonNode slabs = scene.path("slabs");
        for (int i = 0; i < slabs.size(); i++) {
            JsonNode s = slabs.get(i);
            String p = "slabs[" + i + "]";
            registerId(seenIds, issues, s.path("id").asText(""), p + ".id");
            if (!floorIndexById.containsKey(s.path("floorId").asText(""))) {
                issues.add(new ApiException.ValidationIssue(p + ".floorId", "Unknown floorId."));
            }
            checkMaterial(materialIds, issues, s.path("materialId").asText(""), p + ".materialId");
            if (s.has("railing") && s.get("railing").isObject()) {
                checkMaterial(materialIds, issues, s.path("railing").path("materialId").asText(""), p + ".railing.materialId");
            }
        }

        JsonNode roofs = scene.path("roofs");
        for (int i = 0; i < roofs.size(); i++) {
            JsonNode rf = roofs.get(i);
            String p = "roofs[" + i + "]";
            registerId(seenIds, issues, rf.path("id").asText(""), p + ".id");
            if (!floorIndexById.containsKey(rf.path("floorId").asText(""))) {
                issues.add(new ApiException.ValidationIssue(p + ".floorId", "Unknown floorId."));
            }
            checkMaterial(materialIds, issues, rf.path("materialId").asText(""), p + ".materialId");
        }

        JsonNode stairs = scene.path("stairs");
        for (int i = 0; i < stairs.size(); i++) {
            JsonNode st = stairs.get(i);
            String p = "stairs[" + i + "]";
            registerId(seenIds, issues, st.path("id").asText(""), p + ".id");
            Integer fromIdx = floorIndexById.get(st.path("floorId").asText(""));
            Integer toIdx = floorIndexById.get(st.path("toFloorId").asText(""));
            if (fromIdx == null) issues.add(new ApiException.ValidationIssue(p + ".floorId", "Unknown floorId."));
            if (toIdx == null) issues.add(new ApiException.ValidationIssue(p + ".toFloorId", "Unknown toFloorId."));
            if (fromIdx != null && toIdx != null && toIdx != fromIdx + 1) {
                issues.add(new ApiException.ValidationIssue(p + ".toFloorId", "Stair toFloorId must be the next floor directly above floorId."));
            }
            checkMaterial(materialIds, issues, st.path("materialId").asText(""), p + ".materialId");
        }

        JsonNode objects = scene.path("objects");
        for (int i = 0; i < objects.size(); i++) {
            JsonNode obj = objects.get(i);
            String p = "objects[" + i + "]";
            registerId(seenIds, issues, obj.path("id").asText(""), p + ".id");
            if (!floorIndexById.containsKey(obj.path("floorId").asText(""))) {
                issues.add(new ApiException.ValidationIssue(p + ".floorId", "Unknown floorId."));
            }
            JsonNode slots = obj.path("materialSlots");
            if (slots.isObject()) {
                slots.fields().forEachRemaining(entry ->
                        checkMaterial(materialIds, issues, entry.getValue().asText(""), p + ".materialSlots." + entry.getKey()));
            }
        }

        JsonNode siteAreas = scene.path("siteAreas");
        for (int i = 0; i < siteAreas.size(); i++) {
            JsonNode sa = siteAreas.get(i);
            String p = "siteAreas[" + i + "]";
            registerId(seenIds, issues, sa.path("id").asText(""), p + ".id");
            checkMaterial(materialIds, issues, sa.path("materialId").asText(""), p + ".materialId");
        }

        JsonNode cameras = scene.path("cameras");
        for (int i = 0; i < cameras.size(); i++) {
            registerId(seenIds, issues, cameras.get(i).path("id").asText(""), "cameras[" + i + "].id");
        }

        JsonNode tracings = scene.path("tracingImages");
        for (int i = 0; i < tracings.size(); i++) {
            JsonNode t = tracings.get(i);
            String p = "tracingImages[" + i + "]";
            registerId(seenIds, issues, t.path("id").asText(""), p + ".id");
            if (!floorIndexById.containsKey(t.path("floorId").asText(""))) {
                issues.add(new ApiException.ValidationIssue(p + ".floorId", "Unknown floorId."));
            }
        }

        return issues;
    }

    private void registerId(Set<String> seen, List<ApiException.ValidationIssue> issues, String id, String path) {
        if (!id.isEmpty() && !seen.add(id)) {
            issues.add(new ApiException.ValidationIssue(path, "Duplicate ID: " + id));
        }
    }

    private void checkMaterial(Set<String> materialIds, List<ApiException.ValidationIssue> issues, String matId, String path) {
        if (!materialIds.contains(matId)) {
            issues.add(new ApiException.ValidationIssue(path, "Unknown materialId: " + matId));
        }
    }
}
