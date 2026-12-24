package app.homestudio;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class HomeStudioApiTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private JsonNode loadSampleHouse() throws Exception {
        ClassPathResource res = new ClassPathResource("fixtures/sample-house.json");
        return objectMapper.readTree(res.getInputStream());
    }

    private MockHttpSession registerAndGetSession(String email, String displayName) throws Exception {
        String body = objectMapper.writeValueAsString(Map.of(
                "email", email,
                "password", "SecurePass123!",
                "displayName", displayName
        ));
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value(email.toLowerCase()))
                .andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    private byte[] buildMinimalValidGlb(String jsonChunkBody) {
        byte[] jsonBytes = jsonChunkBody.getBytes(StandardCharsets.UTF_8);
        int paddedLen = (jsonBytes.length + 3) & ~3;
        byte[] paddedJson = new byte[paddedLen];
        System.arraycopy(jsonBytes, 0, paddedJson, 0, jsonBytes.length);
        for (int i = jsonBytes.length; i < paddedLen; i++) paddedJson[i] = 0x20; // space padding

        int totalLen = 12 + 8 + paddedLen;
        ByteBuffer buf = ByteBuffer.allocate(totalLen).order(ByteOrder.LITTLE_ENDIAN);
        buf.putInt(0x46546C67); // glTF
        buf.putInt(2); // version 2
        buf.putInt(totalLen);
        buf.putInt(paddedLen);
        buf.putInt(0x4E4F534A); // JSON
        buf.put(paddedJson);
        return buf.array();
    }

    private byte[] minimalValidPng() {
        return new byte[]{
                (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
                0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52
        };
    }

    @Test
    void authLifecycleAndCsrfEnforcement() throws Exception {
        String email = "auth-" + UUID.randomUUID() + "@example.com";

        // Unauthenticated /me returns 401 JSON
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").exists());

        // Missing CSRF token on POST returns 403
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"x@example.com\",\"password\":\"SecurePass123!\",\"displayName\":\"X\"}"))
                .andExpect(status().isForbidden());

        MockHttpSession session = registerAndGetSession(email, "Alex Architect");

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Alex Architect"));

        // Logout invalidates session
        mockMvc.perform(post("/api/auth/logout").with(csrf()).session(session))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isUnauthorized());

        // Login restores authenticated session
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "SecurePass123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email))
                .andReturn();
        MockHttpSession loginSession = (MockHttpSession) loginRes.getRequest().getSession(false);

        mockMvc.perform(get("/api/auth/me").session(loginSession))
                .andExpect(status().isOk());
    }

    @Test
    void projectCrudRevisionConflictVersionsAndSampleFixture() throws Exception {
        MockHttpSession session = registerAndGetSession("proj-" + UUID.randomUUID() + "@example.com", "Dana");
        JsonNode sample = loadSampleHouse();
        String pngB64 = Base64.getEncoder().encodeToString(minimalValidPng());

        // Create project with sample-house fixture + PNG thumbnail
        MvcResult createRes = mockMvc.perform(post("/api/projects")
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Family House",
                                "scene", sample,
                                "thumbnailPng", pngB64
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.floorCount").value(2))
                .andReturn();

        JsonNode created = objectMapper.readTree(createRes.getResponse().getContentAsString());
        String projectId = created.get("id").asText();

        // Thumbnail endpoint serves PNG with nosniff
        mockMvc.perform(get("/api/projects/" + projectId + "/thumbnail").session(session))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));

        // Save named version v1
        MvcResult v1Res = mockMvc.perform(post("/api/projects/" + projectId + "/versions")
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Baseline v1\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        String v1Id = objectMapper.readTree(v1Res.getResponse().getContentAsString()).get("id").asText();

        // Update scene with matching revision 1 -> revision becomes 2
        ObjectNode editedScene = (ObjectNode) created.get("scene").deepCopy();
        editedScene.put("name", "Family House Edited");
        mockMvc.perform(put("/api/projects/" + projectId + "/scene")
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "scene", editedScene,
                                "baseRevision", 1
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(2));

        // Stale baseRevision 1 -> 409 Conflict with currentRevision=2
        mockMvc.perform(put("/api/projects/" + projectId + "/scene")
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "scene", editedScene,
                                "baseRevision", 1
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.currentRevision").value(2));

        // Restore v1 -> automatically snapshots current state as "Before restore (Baseline v1)"
        mockMvc.perform(post("/api/projects/" + projectId + "/versions/" + v1Id + "/restore")
                        .with(csrf())
                        .session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(3))
                .andExpect(jsonPath("$.scene.name").value("Family House"));

        MvcResult versionsRes = mockMvc.perform(get("/api/projects/" + projectId + "/versions").session(session))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode versions = objectMapper.readTree(versionsRes.getResponse().getContentAsString());
        assertThat(versions.size()).isEqualTo(2);
        assertThat(versionsRes.getResponse().getContentAsString()).contains("Before restore");

        // Duplicate project and duplicate version
        mockMvc.perform(post("/api/projects/" + projectId + "/duplicate").with(csrf()).session(session))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/projects/" + projectId + "/versions/" + v1Id + "/duplicate").with(csrf()).session(session))
                .andExpect(status().isCreated());

        // Archive & delete
        mockMvc.perform(patch("/api/projects/" + projectId)
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"archived\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.archived").value(true));

        mockMvc.perform(delete("/api/projects/" + projectId).with(csrf()).session(session))
                .andExpect(status().isNoContent());
    }

    @Test
    void sceneValidationRejectsInvalidSchemaAndBrokenReferences() throws Exception {
        MockHttpSession session = registerAndGetSession("val-" + UUID.randomUUID() + "@example.com", "Val");

        // Bad schemaVersion -> 422
        mockMvc.perform(post("/api/projects")
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Bad\",\"scene\":{\"schemaVersion\":99}}"))
                .andExpect(status().isUnprocessableEntity());

        // Broken material reference -> 422
        ObjectNode broken = (ObjectNode) loadSampleHouse();
        ((ObjectNode) broken.get("plot")).put("terrainMaterialId", "mat-does-not-exist");
        mockMvc.perform(post("/api/projects")
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("name", "Broken", "scene", broken))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.issues[0].path").value("plot.terrainMaterialId"));
    }

    @Test
    void crossUserIsolationReturns404ForEveryProjectVersionAndAssetEndpoint() throws Exception {
        MockHttpSession sessionA = registerAndGetSession("usera-" + UUID.randomUUID() + "@example.com", "User A");
        MockHttpSession sessionB = registerAndGetSession("userb-" + UUID.randomUUID() + "@example.com", "User B");

        JsonNode sample = loadSampleHouse();
        String pngB64 = Base64.getEncoder().encodeToString(minimalValidPng());

        MvcResult createdRes = mockMvc.perform(post("/api/projects")
                        .with(csrf())
                        .session(sessionA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "User A Private House",
                                "scene", sample,
                                "thumbnailPng", pngB64
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String projectId = objectMapper.readTree(createdRes.getResponse().getContentAsString()).get("id").asText();

        MvcResult verRes = mockMvc.perform(post("/api/projects/" + projectId + "/versions")
                        .with(csrf())
                        .session(sessionA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Secret v1\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        String versionId = objectMapper.readTree(verRes.getResponse().getContentAsString()).get("id").asText();

        MockMultipartFile validPng = new MockMultipartFile("file", "plan.png", "image/png", minimalValidPng());
        MvcResult assetRes = mockMvc.perform(multipart("/api/assets")
                        .file(validPng)
                        .param("kind", "IMAGE")
                        .param("projectId", projectId)
                        .with(csrf())
                        .session(sessionA))
                .andExpect(status().isCreated())
                .andReturn();
        String assetId = objectMapper.readTree(assetRes.getResponse().getContentAsString()).get("id").asText();

        // User B must receive 404 on ALL of User A's resources
        mockMvc.perform(get("/api/projects/" + projectId).session(sessionB)).andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/projects/" + projectId).with(csrf()).session(sessionB)
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Stolen\"}")).andExpect(status().isNotFound());
        mockMvc.perform(put("/api/projects/" + projectId + "/scene").with(csrf()).session(sessionB)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("scene", sample, "baseRevision", 1))))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/projects/" + projectId).with(csrf()).session(sessionB)).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/projects/" + projectId + "/duplicate").with(csrf()).session(sessionB)).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/projects/" + projectId + "/thumbnail").session(sessionB)).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/projects/" + projectId + "/versions").session(sessionB)).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/projects/" + projectId + "/versions/" + versionId + "/restore").with(csrf()).session(sessionB))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/assets/" + assetId).session(sessionB)).andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/assets/" + assetId).with(csrf()).session(sessionB)).andExpect(status().isNotFound());
    }

    @Test
    void uploadValidationRejectsUnsafeFilesAndAcceptsValidGlbAndPng() throws Exception {
        MockHttpSession session = registerAndGetSession("up-" + UUID.randomUUID() + "@example.com", "Uploader");

        // 1. Fake GLB (bad magic) -> 422
        MockMultipartFile fakeGlb = new MockMultipartFile("file", "bad.glb", "model/gltf-binary", "not-a-glb-file".getBytes());
        mockMvc.perform(multipart("/api/assets").file(fakeGlb).param("kind", "GLB").with(csrf()).session(session))
                .andExpect(status().isUnprocessableEntity());

        // 2. GLB with external buffer URI -> 422
        byte[] extUriGlb = buildMinimalValidGlb("{\"asset\":{\"version\":\"2.0\"},\"buffers\":[{\"byteLength\":12,\"uri\":\"http://evil.local/x.bin\"}]}");
        mockMvc.perform(multipart("/api/assets")
                        .file(new MockMultipartFile("file", "ext.glb", "model/gltf-binary", extUriGlb))
                        .param("kind", "GLB").with(csrf()).session(session))
                .andExpect(status().isUnprocessableEntity());

        // 3. GLB with > 300k vertices -> 422
        byte[] hugeVertsGlb = buildMinimalValidGlb("{\"asset\":{\"version\":\"2.0\"},\"accessors\":[{\"count\":350000}],\"meshes\":[{\"primitives\":[{\"attributes\":{\"POSITION\":0}}]}]}");
        mockMvc.perform(multipart("/api/assets")
                        .file(new MockMultipartFile("file", "huge.glb", "model/gltf-binary", hugeVertsGlb))
                        .param("kind", "GLB").with(csrf()).session(session))
                .andExpect(status().isUnprocessableEntity());

        // 4. SVG image upload -> 422
        MockMultipartFile svgFile = new MockMultipartFile("file", "plan.svg", "image/svg+xml", "<svg xmlns='http://www.w3.org/2000/svg'></svg>".getBytes());
        mockMvc.perform(multipart("/api/assets").file(svgFile).param("kind", "IMAGE").with(csrf()).session(session))
                .andExpect(status().isUnprocessableEntity());

        // 5. Valid small GLB -> 201 and downloadable with nosniff header
        byte[] validGlb = buildMinimalValidGlb("{\"asset\":{\"version\":\"2.0\"},\"accessors\":[{\"count\":24}],\"meshes\":[{\"primitives\":[{\"attributes\":{\"POSITION\":0}}]}]}");
        MvcResult okRes = mockMvc.perform(multipart("/api/assets")
                        .file(new MockMultipartFile("file", "chair.glb", "model/gltf-binary", validGlb))
                        .param("kind", "GLB").with(csrf()).session(session))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.contentType").value("model/gltf-binary"))
                .andReturn();
        String assetId = objectMapper.readTree(okRes.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(get("/api/assets/" + assetId).session(session))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
    }
}
