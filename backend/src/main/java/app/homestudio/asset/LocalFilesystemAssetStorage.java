package app.homestudio.asset;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.UUID;

@Service
public class LocalFilesystemAssetStorage implements AssetStorage {
    private final Path baseDir;

    public LocalFilesystemAssetStorage(@Value("${homestudio.asset-dir:./storage/assets}") String assetDir) throws IOException {
        this.baseDir = Paths.get(assetDir).toAbsolutePath().normalize();
        Files.createDirectories(this.baseDir);
    }

    @Override
    public String store(byte[] content) throws IOException {
        // Storage keys are strictly server-generated UUIDs; user filenames never touch filesystem paths
        String key = UUID.randomUUID().toString();
        Path target = resolveSafe(key);
        Files.write(target, content);
        return key;
    }

    @Override
    public byte[] load(String storageKey) throws IOException {
        Path target = resolveSafe(storageKey);
        return Files.readAllBytes(target);
    }

    @Override
    public void delete(String storageKey) throws IOException {
        Path target = resolveSafe(storageKey);
        Files.deleteIfExists(target);
    }

    private Path resolveSafe(String key) {
        if (key == null || !key.matches("^[a-fA-F0-9-]{36}$")) {
            throw new IllegalArgumentException("Invalid asset storage key.");
        }
        Path resolved = baseDir.resolve(key).normalize();
        if (!resolved.startsWith(baseDir)) {
            throw new IllegalArgumentException("Path traversal detected.");
        }
        return resolved;
    }
}
