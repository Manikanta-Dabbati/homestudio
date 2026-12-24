package app.homestudio.asset;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AssetRepository extends JpaRepository<AssetEntity, String> {
    Optional<AssetEntity> findByIdAndOwnerId(String id, String ownerId);
    List<AssetEntity> findByOwnerIdOrderByCreatedAtDesc(String ownerId);
    List<AssetEntity> findByOwnerIdAndProjectIdOrderByCreatedAtDesc(String ownerId, String projectId);
}
