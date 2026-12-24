package app.homestudio.project;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<ProjectEntity, String> {
    List<ProjectEntity> findByOwnerIdAndArchivedOrderByUpdatedAtDesc(String ownerId, boolean archived);
    Optional<ProjectEntity> findByIdAndOwnerId(String id, String ownerId);
}
