package app.homestudio.project;

import app.homestudio.common.ApiException;
import app.homestudio.scene.SceneValidationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@Service
public class ProjectService {
    private static final int MAX_THUMBNAIL_BYTES = 1024 * 1024; // 1 MB

    private final ProjectRepository projectRepository;
    private final SceneValidationService sceneValidation;
    private final ObjectMapper objectMapper;

    public ProjectService(
            ProjectRepository projectRepository,
            SceneValidationService sceneValidation,
            ObjectMapper objectMapper
    ) {
        this.projectRepository = projectRepository;
        this.sceneValidation = sceneValidation;
        this.objectMapper = objectMapper;
    }

    public record ProjectSummary(
            String id,
            String name,
            boolean archived,
            int revision,
            int floorCount,
            boolean hasThumbnail,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record ProjectDetail(
            String id,
            String name,
            boolean archived,
            int revision,
            int schemaVersion,
            int floorCount,
            boolean hasThumbnail,
            JsonNode scene,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record SaveSceneResult(int revision, Instant updatedAt) {}

    public List<ProjectSummary> listProjects(String ownerId, boolean archived) {
        return projectRepository.findByOwnerIdAndArchivedOrderByUpdatedAtDesc(ownerId, archived)
                .stream()
                .map(this::toSummary)
                .toList();
    }

    public ProjectEntity requireOwned(String projectId, String ownerId) {
        return projectRepository.findByIdAndOwnerId(projectId, ownerId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Project not found."));
    }

    public ProjectDetail getProject(String projectId, String ownerId) {
        return toDetail(requireOwned(projectId, ownerId));
    }

    @Transactional
    public ProjectDetail createProject(String ownerId, String name, JsonNode sceneNode, String thumbnailBase64) {
        String projectId = UUID.randomUUID().toString();
        JsonNode normalizedScene = assignSceneIdentity(sceneNode, projectId, name);
        SceneValidationService.ValidatedScene validated = sceneValidation.validate(normalizedScene);

        Instant now = Instant.now();
        ProjectEntity entity = new ProjectEntity();
        entity.setId(projectId);
        entity.setOwnerId(ownerId);
        entity.setName(name.trim());
        entity.setArchived(false);
        entity.setSceneJson(validated.serializedJson());
        entity.setSchemaVersion(validated.schemaVersion());
        entity.setRevision(1);
        entity.setFloorCount(validated.floorCount());
        entity.setThumbnail(decodePngThumbnail(thumbnailBase64));
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        projectRepository.save(entity);
        return toDetail(entity);
    }

    @Transactional
    public ProjectSummary patchProject(String projectId, String ownerId, String name, Boolean archived) {
        ProjectEntity entity = requireOwned(projectId, ownerId);
        if (name != null) {
            String trimmed = name.trim();
            if (trimmed.isEmpty() || trimmed.length() > 200) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Project name must be between 1 and 200 characters.");
            }
            entity.setName(trimmed);
            try {
                JsonNode node = objectMapper.readTree(entity.getSceneJson());
                if (node instanceof ObjectNode obj) {
                    obj.put("name", trimmed);
                    entity.setSceneJson(objectMapper.writeValueAsString(obj));
                }
            } catch (IOException ignored) {
                // keep existing scene json
            }
        }
        if (archived != null) {
            entity.setArchived(archived);
        }
        entity.setUpdatedAt(Instant.now());
        projectRepository.save(entity);
        return toSummary(entity);
    }

    @Transactional
    public SaveSceneResult saveScene(
            String projectId,
            String ownerId,
            JsonNode sceneNode,
            int baseRevision,
            String thumbnailBase64
    ) {
        ProjectEntity entity = requireOwned(projectId, ownerId);
        if (entity.getRevision() != baseRevision) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "Project was updated elsewhere. Resolve conflict before saving.",
                    null,
                    entity.getRevision()
            );
        }

        SceneValidationService.ValidatedScene validated = sceneValidation.validate(sceneNode);
        entity.setSceneJson(validated.serializedJson());
        entity.setSchemaVersion(validated.schemaVersion());
        entity.setFloorCount(validated.floorCount());
        entity.setRevision(entity.getRevision() + 1);
        String sceneName = sceneNode.path("name").asText("").trim();
        if (!sceneName.isEmpty() && sceneName.length() <= 200) {
            entity.setName(sceneName);
        }
        if (thumbnailBase64 != null) {
            entity.setThumbnail(decodePngThumbnail(thumbnailBase64));
        }
        entity.setUpdatedAt(Instant.now());
        projectRepository.save(entity);
        return new SaveSceneResult(entity.getRevision(), entity.getUpdatedAt());
    }

    @Transactional
    public ProjectDetail duplicateProject(String projectId, String ownerId, String customName) {
        ProjectEntity source = requireOwned(projectId, ownerId);
        String copyName = (customName != null && !customName.trim().isEmpty())
                ? customName.trim()
                : source.getName() + " (Copy)";
        JsonNode sceneNode = parseJson(source.getSceneJson());
        ProjectDetail created = createProject(ownerId, copyName, sceneNode, null);
        if (source.getThumbnail() != null) {
            ProjectEntity createdEntity = requireOwned(created.id(), ownerId);
            createdEntity.setThumbnail(source.getThumbnail().clone());
            projectRepository.save(createdEntity);
            return toDetail(createdEntity);
        }
        return created;
    }

    @Transactional
    public void deleteProject(String projectId, String ownerId) {
        ProjectEntity entity = requireOwned(projectId, ownerId);
        projectRepository.delete(entity);
    }

    public byte[] getThumbnail(String projectId, String ownerId) {
        ProjectEntity entity = requireOwned(projectId, ownerId);
        if (entity.getThumbnail() == null || entity.getThumbnail().length == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Thumbnail not found.");
        }
        return entity.getThumbnail();
    }

    public ProjectSummary toSummary(ProjectEntity e) {
        return new ProjectSummary(
                e.getId(),
                e.getName(),
                e.isArchived(),
                e.getRevision(),
                e.getFloorCount(),
                e.getThumbnail() != null && e.getThumbnail().length > 0,
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }

    public ProjectDetail toDetail(ProjectEntity e) {
        return new ProjectDetail(
                e.getId(),
                e.getName(),
                e.isArchived(),
                e.getRevision(),
                e.getSchemaVersion(),
                e.getFloorCount(),
                e.getThumbnail() != null && e.getThumbnail().length > 0,
                parseJson(e.getSceneJson()),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }

    public JsonNode parseJson(String raw) {
        try {
            return objectMapper.readTree(raw);
        } catch (IOException e) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored scene JSON is unreadable.");
        }
    }

    private JsonNode assignSceneIdentity(JsonNode sceneNode, String projectId, String name) {
        if (sceneNode instanceof ObjectNode obj) {
            ObjectNode copy = obj.deepCopy();
            copy.put("id", projectId);
            if (name != null && !name.trim().isEmpty()) {
                copy.put("name", name.trim());
            }
            return copy;
        }
        return sceneNode;
    }

    private byte[] decodePngThumbnail(String rawBase64) {
        if (rawBase64 == null || rawBase64.isBlank()) return null;
        String payload = rawBase64.contains(",") ? rawBase64.substring(rawBase64.indexOf(',') + 1) : rawBase64;
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(payload);
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid base64 thumbnail.");
        }
        if (bytes.length > MAX_THUMBNAIL_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thumbnail exceeds 1 MB limit.");
        }
        if (bytes.length < 8
                || bytes[0] != (byte) 0x89
                || bytes[1] != 0x50
                || bytes[2] != 0x4E
                || bytes[3] != 0x47) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thumbnail must be a valid PNG image.");
        }
        return bytes;
    }
}
