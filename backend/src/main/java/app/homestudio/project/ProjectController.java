package app.homestudio.project;

import app.homestudio.auth.HomeStudioUserDetails;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {
    private final ProjectService projectService;

    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    public record CreateProjectRequest(
            @NotBlank @Size(max = 200) String name,
            @NotNull JsonNode scene,
            String thumbnailPng
    ) {}

    public record PatchProjectRequest(
            @Size(min = 1, max = 200) String name,
            Boolean archived
    ) {}

    public record SaveSceneRequest(
            @NotNull JsonNode scene,
            @NotNull @Min(1) Integer baseRevision,
            String thumbnailPng
    ) {}

    public record DuplicateRequest(@Size(max = 200) String name) {}

    @GetMapping
    public List<ProjectService.ProjectSummary> list(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @RequestParam(defaultValue = "false") boolean archived
    ) {
        return projectService.listProjects(user.getUserId(), archived);
    }

    @PostMapping
    public ResponseEntity<ProjectService.ProjectDetail> create(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @Valid @RequestBody CreateProjectRequest req
    ) {
        ProjectService.ProjectDetail detail =
                projectService.createProject(user.getUserId(), req.name(), req.scene(), req.thumbnailPng());
        return ResponseEntity.status(HttpStatus.CREATED).body(detail);
    }

    @GetMapping("/{id}")
    public ProjectService.ProjectDetail get(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String id
    ) {
        return projectService.getProject(id, user.getUserId());
    }

    @PatchMapping("/{id}")
    public ProjectService.ProjectSummary patch(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String id,
            @Valid @RequestBody PatchProjectRequest req
    ) {
        return projectService.patchProject(id, user.getUserId(), req.name(), req.archived());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String id
    ) {
        projectService.deleteProject(id, user.getUserId());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/scene")
    public ProjectService.SaveSceneResult saveScene(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String id,
            @Valid @RequestBody SaveSceneRequest req
    ) {
        return projectService.saveScene(id, user.getUserId(), req.scene(), req.baseRevision(), req.thumbnailPng());
    }

    @PostMapping("/{id}/duplicate")
    public ResponseEntity<ProjectService.ProjectDetail> duplicate(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String id,
            @RequestBody(required = false) DuplicateRequest req
    ) {
        ProjectService.ProjectDetail created =
                projectService.duplicateProject(id, user.getUserId(), req != null ? req.name() : null);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{id}/thumbnail")
    public ResponseEntity<byte[]> thumbnail(
            @AuthenticationPrincipal HomeStudioUserDetails user,
            @PathVariable String id
    ) {
        byte[] bytes = projectService.getThumbnail(id, user.getUserId());
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_PNG)
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"thumbnail.png\"")
                .body(bytes);
    }
}
