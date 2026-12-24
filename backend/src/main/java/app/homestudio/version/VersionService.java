package app.homestudio.version;

import app.homestudio.common.ApiException;
import app.homestudio.project.ProjectEntity;
import app.homestudio.project.ProjectRepository;
import app.homestudio.project.ProjectService;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class VersionService {
    private final ProjectService projectService;
    private final ProjectRepository projectRepository;
    private final ProjectVersionRepository versionRepository;

    public VersionService(
            ProjectService projectService,
            ProjectRepository projectRepository,
            ProjectVersionRepository versionRepository
    ) {
        this.projectService = projectService;
        this.projectRepository = projectRepository;
        this.versionRepository = versionRepository;
    }

    public record VersionSummary(
            String id,
            String projectId,
            String name,
            int schemaVersion,
            int sourceRevision,
            Instant createdAt
    ) {}

    public record VersionDetail(
            String id,
            String projectId,
            String name,
            int schemaVersion,
            int sourceRevision,
            JsonNode scene,
            Instant createdAt
    ) {}

    public List<VersionSummary> listVersions(String projectId, String ownerId) {
        projectService.requireOwned(projectId, ownerId);
        return versionRepository.findByProjectIdOrderByCreatedAtDesc(projectId)
                .stream()
                .map(this::toSummary)
                .toList();
    }

    @Transactional
    public VersionSummary createVersion(String projectId, String ownerId, String name) {
        ProjectEntity project = projectService.requireOwned(projectId, ownerId);
        ProjectVersionEntity v = snapshotProject(project, name.trim());
        versionRepository.save(v);
        return toSummary(v);
    }

    public VersionDetail getVersion(String projectId, String versionId, String ownerId) {
        projectService.requireOwned(projectId, ownerId);
        ProjectVersionEntity v = versionRepository.findByIdAndProjectId(versionId, projectId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Version not found."));
        return new VersionDetail(
                v.getId(),
                v.getProjectId(),
                v.getName(),
                v.getSchemaVersion(),
                v.getSourceRevision(),
                projectService.parseJson(v.getSceneJson()),
                v.getCreatedAt()
        );
    }

    @Transactional
    public void deleteVersion(String projectId, String versionId, String ownerId) {
        projectService.requireOwned(projectId, ownerId);
        ProjectVersionEntity v = versionRepository.findByIdAndProjectId(versionId, projectId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Version not found."));
        versionRepository.delete(v);
    }

    @Transactional
    public ProjectService.ProjectDetail restoreVersion(String projectId, String versionId, String ownerId) {
        ProjectEntity project = projectService.requireOwned(projectId, ownerId);
        ProjectVersionEntity target = versionRepository.findByIdAndProjectId(versionId, projectId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Version not found."));

        // Preserve current state automatically before overwriting so nothing is ever lost
        ProjectVersionEntity safetySnapshot = snapshotProject(project, "Before restore (" + target.getName() + ")");
        versionRepository.save(safetySnapshot);

        JsonNode restoredNode = projectService.parseJson(target.getSceneJson());
        project.setSceneJson(target.getSceneJson());
        project.setSchemaVersion(target.getSchemaVersion());
        project.setFloorCount(restoredNode.path("floors").size());
        project.setRevision(project.getRevision() + 1);
        project.setUpdatedAt(Instant.now());
        projectRepository.save(project);

        return projectService.toDetail(project);
    }

    @Transactional
    public ProjectService.ProjectDetail duplicateVersionAsProject(
            String projectId,
            String versionId,
            String ownerId,
            String customName
    ) {
        ProjectEntity source = projectService.requireOwned(projectId, ownerId);
        ProjectVersionEntity v = versionRepository.findByIdAndProjectId(versionId, projectId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Version not found."));
        String newName = (customName != null && !customName.trim().isEmpty())
                ? customName.trim()
                : source.getName() + " — " + v.getName();
        JsonNode sceneNode = projectService.parseJson(v.getSceneJson());
        return projectService.createProject(ownerId, newName, sceneNode, null);
    }

    private ProjectVersionEntity snapshotProject(ProjectEntity project, String versionName) {
        ProjectVersionEntity v = new ProjectVersionEntity();
        v.setId(UUID.randomUUID().toString());
        v.setProjectId(project.getId());
        v.setName(versionName.length() > 200 ? versionName.substring(0, 200) : versionName);
        v.setSceneJson(project.getSceneJson());
        v.setSchemaVersion(project.getSchemaVersion());
        v.setSourceRevision(project.getRevision());
        v.setCreatedAt(Instant.now());
        return v;
    }

    private VersionSummary toSummary(ProjectVersionEntity v) {
        return new VersionSummary(
                v.getId(),
                v.getProjectId(),
                v.getName(),
                v.getSchemaVersion(),
                v.getSourceRevision(),
                v.getCreatedAt()
        );
    }
}
