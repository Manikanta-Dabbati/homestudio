package app.homestudio.version;

import app.homestudio.auth.HomeStudioUserDetails;
import app.homestudio.project.ProjectService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/projects/{projectId}/versions")
public class VersionController {
    private final VersionService versionService;

    public VersionController(VersionService versionService) {
        this.versionService = versionService;
    }

    public record CreateVersionRequest(@NotBlank @Size(max = 200) String name) {}
    public record DuplicateVersionRequest(@Size(max = 200) String name) {}

    @GetMapping
    public List<VersionService.VersionSummary> list(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String projectId
    ) {
        return versionService.listVersions(projectId, user.getUserId());
    }

    @PostMapping
    public ResponseEntity<VersionService.VersionSummary> create(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String projectId,
            @Valid @RequestBody CreateVersionRequest req
    ) {
        VersionService.VersionSummary created = versionService.createVersion(projectId, user.getUserId(), req.name());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{versionId}")
    public VersionService.VersionDetail get(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String projectId,
            @PathVariable String versionId
    ) {
        return versionService.getVersion(projectId, versionId, user.getUserId());
    }

    @DeleteMapping("/{versionId}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String projectId,
            @PathVariable String versionId
    ) {
        versionService.deleteVersion(projectId, versionId, user.getUserId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{versionId}/restore")
    public ProjectService.ProjectDetail restore(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String projectId,
            @PathVariable String versionId
    ) {
        return versionService.restoreVersion(projectId, versionId, user.getUserId());
    }

    @PostMapping("/{versionId}/duplicate")
    public ResponseEntity<ProjectService.ProjectDetail> duplicate(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String projectId,
            @PathVariable String versionId,
            @RequestBody(required = false) DuplicateVersionRequest req
    ) {
        ProjectService.ProjectDetail created = versionService.duplicateVersionAsProject(
                projectId,
                versionId,
                user.getUserId(),
                req != null ? req.name() : null
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }
}
