package app.homestudio.version;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProjectVersionRepository extends JpaRepository<ProjectVersionEntity, String> {
    List<ProjectVersionEntity> findByProjectIdOrderByCreatedAtDesc(String projectId);
    Optional<ProjectVersionEntity> findByIdAndProjectId(String id, String projectId);
}
