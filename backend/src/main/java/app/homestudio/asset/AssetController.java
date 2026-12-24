package app.homestudio.asset;

import app.homestudio.auth.HomeStudioUserDetails;
import app.homestudio.common.ApiException;
import app.homestudio.project.ProjectService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/assets")
public class AssetController {
    private final AssetRepository assetRepository;
    private final AssetStorage assetStorage;
    private final AssetValidator assetValidator;
    private final ProjectService projectService;

    public AssetController(
            AssetRepository assetRepository,
            AssetStorage assetStorage,
            AssetValidator assetValidator,
            ProjectService projectService
    ) {
        this.assetRepository = assetRepository;
        this.assetStorage = assetStorage;
        this.assetValidator = assetValidator;
        this.projectService = projectService;
    }

    public record AssetSummary(
            String id,
            String projectId,
            String kind,
            String filename,
            String contentType,
            long sizeBytes,
            Instant createdAt
    ) {}

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<AssetSummary> upload(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @RequestParam("file") MultipartFile file,
            @RequestParam("kind") String kind,
            @RequestParam(value = "projectId", required = false) String projectId
    ) throws IOException {
        if (projectId != null && !projectId.isBlank()) {
            projectService.requireOwned(projectId, user.getUserId());
        } else {
            projectId = null;
        }

        byte[] bytes = file.getBytes();
        String sanitizedName = sanitizeFilename(file.getOriginalFilename());
        String detectedContentType = assetValidator.validateAndDetectContentType(kind, bytes, sanitizedName);
        String storageKey = assetStorage.store(bytes);

        AssetEntity entity = new AssetEntity();
        entity.setId(UUID.randomUUID().toString());
        entity.setOwnerId(user.getUserId());
        entity.setProjectId(projectId);
        entity.setKind(kind.toUpperCase());
        entity.setFilename(sanitizedName);
        entity.setContentType(detectedContentType);
        entity.setSizeBytes(bytes.length);
        entity.setStorageKey(storageKey);
        entity.setCreatedAt(Instant.now());
        assetRepository.save(entity);

        return ResponseEntity.status(HttpStatus.CREATED).body(toSummary(entity));
    }

    @GetMapping
    public List<AssetSummary> list(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @RequestParam(value = "projectId", required = false) String projectId
    ) {
        List<AssetEntity> entities = (projectId != null && !projectId.isBlank())
                ? assetRepository.findByOwnerIdAndProjectIdOrderByCreatedAtDesc(user.getUserId(), projectId)
                : assetRepository.findByOwnerIdOrderByCreatedAtDesc(user.getUserId());
        return entities.stream().map(this::toSummary).toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<byte[]> download(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String id
    ) throws IOException {
        AssetEntity entity = assetRepository.findByIdAndOwnerId(id, user.getUserId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Asset not found."));
        byte[] bytes = assetStorage.load(entity.getStorageKey());
        ContentDisposition disp = ContentDisposition.attachment().filename(entity.getFilename()).build();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(entity.getContentType()))
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, disp.toString())
                .body(bytes);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String id
    ) throws IOException {
        AssetEntity entity = assetRepository.findByIdAndOwnerId(id, user.getUserId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Asset not found."));
        assetRepository.delete(entity);
        assetStorage.delete(entity.getStorageKey());
        return ResponseEntity.noContent().build();
    }

    private AssetSummary toSummary(AssetEntity e) {
        return new AssetSummary(
                e.getId(),
                e.getProjectId(),
                e.getKind(),
                e.getFilename(),
                e.getContentType(),
                e.getSizeBytes(),
                e.getCreatedAt()
        );
    }

    private String sanitizeFilename(String raw) {
        if (raw == null || raw.isBlank()) return "upload.bin";
        String base = raw.replace('\\', '/');
        int slash = base.lastIndexOf('/');
        if (slash >= 0) base = base.substring(slash + 1);
        String cleaned = base.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (cleaned.isBlank()) return "upload.bin";
        return cleaned.length() > 180 ? cleaned.substring(0, 180) : cleaned;
    }
}
