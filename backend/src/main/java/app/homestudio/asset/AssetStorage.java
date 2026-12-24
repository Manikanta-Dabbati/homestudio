package app.homestudio.asset;

import java.io.IOException;

public interface AssetStorage {
    String store(byte[] content) throws IOException;
    byte[] load(String storageKey) throws IOException;
    void delete(String storageKey) throws IOException;
}
