package app.homestudio.asset;

import app.homestudio.common.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

@Service
public class AssetValidator {
    public static final int MAX_GLB_BYTES = 15 * 1024 * 1024;
    public static final int MAX_IMAGE_BYTES = 10 * 1024 * 1024;
    public static final int MAX_GLB_VERTICES = 300_000;
    public static final int MAX_GLB_MESHES = 500;

    private final ObjectMapper objectMapper;

    public AssetValidator(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public String validateAndDetectContentType(String kind, byte[] data, String originalFilename) {
        if (data == null || data.length == 0) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Uploaded file is empty.");
        }

        if ("GLB".equalsIgnoreCase(kind)) {
            validateGlb(data);
            return "model/gltf-binary";
        }
        if ("IMAGE".equalsIgnoreCase(kind)) {
            return validateImage(data, originalFilename);
        }
        throw new ApiException(HttpStatus.BAD_REQUEST, "Unsupported asset kind: " + kind);
    }

    private void validateGlb(byte[] data) {
        if (data.length > MAX_GLB_BYTES) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GLB file exceeds 15 MB limit.");
        }
        if (data.length < 20) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid GLB file: header truncated.");
        }

        ByteBuffer buf = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
        int magic = buf.getInt(0);
        int version = buf.getInt(4);
        int totalLength = buf.getInt(8);

        // Magic 'glTF' = 0x46546C67
        if (magic != 0x46546C67) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid GLB magic bytes.");
        }
        if (version != 2) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Only glTF 2.0 binary (.glb) files are supported.");
        }
        if (totalLength > data.length || totalLength < 20) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Corrupt GLB length header.");
        }

        int chunkLen = buf.getInt(12);
        int chunkType = buf.getInt(16);
        // JSON chunk type 'JSON' = 0x4E4F534A
        if (chunkType != 0x4E4F534A || chunkLen <= 0 || 20 + chunkLen > data.length) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GLB missing valid JSON chunk.");
        }

        String jsonStr = new String(data, 20, chunkLen, StandardCharsets.UTF_8);
        JsonNode root;
        try {
            root = objectMapper.readTree(jsonStr);
        } catch (IOException e) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GLB JSON chunk is not valid JSON.");
        }

        // Reject external URI references on buffers or images (SSRF / external resource safety)
        for (JsonNode b : root.path("buffers")) {
            if (b.hasNonNull("uri") && !b.path("uri").asText("").isBlank()) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GLB files with external buffer URIs are rejected.");
            }
        }
        for (JsonNode img : root.path("images")) {
            if (img.hasNonNull("uri") && !img.path("uri").asText("").isBlank()) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GLB files with external image URIs are rejected.");
            }
        }

        JsonNode meshes = root.path("meshes");
        if (meshes.isArray() && meshes.size() > MAX_GLB_MESHES) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GLB exceeds maximum of " + MAX_GLB_MESHES + " meshes.");
        }

        JsonNode accessors = root.path("accessors");
        long totalVertices = 0;
        if (meshes.isArray() && accessors.isArray()) {
            for (JsonNode mesh : meshes) {
                for (JsonNode prim : mesh.path("primitives")) {
                    JsonNode posIdx = prim.path("attributes").path("POSITION");
                    if (posIdx.isInt()) {
                        int idx = posIdx.intValue();
                        if (idx >= 0 && idx < accessors.size()) {
                            totalVertices += accessors.get(idx).path("count").asLong(0);
                        }
                    }
                }
            }
        }

        if (totalVertices > MAX_GLB_VERTICES) {
            throw new ApiException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "GLB vertex count (" + totalVertices + ") exceeds limit of " + MAX_GLB_VERTICES + "."
            );
        }
    }

    private String validateImage(byte[] data, String originalFilename) {
        if (data.length > MAX_IMAGE_BYTES) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Image exceeds 10 MB limit.");
        }

        // Explicitly reject SVG by extension or XML/SVG prefix
        if (originalFilename != null && originalFilename.toLowerCase().endsWith(".svg")) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "SVG uploads are not allowed.");
        }
        String headText = new String(data, 0, Math.min(data.length, 256), StandardCharsets.UTF_8).toLowerCase();
        if (headText.contains("<svg") || headText.contains("<!doctype svg")) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "SVG uploads are not allowed.");
        }

        // PNG magic: 89 50 4E 47 0D 0A 1A 0A
        if (data.length >= 8
                && data[0] == (byte) 0x89 && data[1] == 0x50 && data[2] == 0x4E && data[3] == 0x47
                && data[4] == 0x0D && data[5] == 0x0A && data[6] == 0x1A && data[7] == 0x0A) {
            return "image/png";
        }
        // JPEG magic: FF D8 FF
        if (data.length >= 3
                && data[0] == (byte) 0xFF && data[1] == (byte) 0xD8 && data[2] == (byte) 0xFF) {
            return "image/jpeg";
        }
        // WebP magic: RIFF....WEBP
        if (data.length >= 12
                && data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F'
                && data[8] == 'W' && data[9] == 'E' && data[10] == 'B' && data[11] == 'P') {
            return "image/webp";
        }

        throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Unsupported image format; only PNG, JPEG, and WebP are accepted.");
    }
}
