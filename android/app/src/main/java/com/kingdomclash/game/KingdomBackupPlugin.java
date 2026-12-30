package com.kingdomclash.game;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "KingdomBackup")
public class KingdomBackupPlugin extends Plugin {

    private static final String BACKUP_FILENAME = "kingdom-clash-save.json";
    private static final String INTERNAL_FILENAME = "kingdom-clash-backup.json";
    private String pendingSaveData = null;

    @PluginMethod
    public void writeDownloadBackup(PluginCall call) {
        String data = call.getString("data");
        if (data == null || data.isEmpty()) {
            call.reject("Backup data is empty");
            return;
        }

        byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
        boolean internalOk = writeInternalFile(bytes);
        String publicPath = "";

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            publicPath = writeMediaStoreDownload(bytes);
        } else {
            File extDir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
            if (extDir != null) {
                File folder = new File(extDir, "KingdomClash");
                if (folder.exists() || folder.mkdirs()) {
                    File outFile = new File(folder, BACKUP_FILENAME);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        publicPath = outFile.getAbsolutePath();
                    } catch (IOException ignored) {
                    }
                }
            }
        }

        JSObject ret = new JSObject();
        ret.put("ok", internalOk || !publicPath.isEmpty());
        ret.put("publicPath", publicPath);
        call.resolve(ret);
    }

    @PluginMethod
    public void readInternalBackup(PluginCall call) {
        File internalFile = new File(getContext().getFilesDir(), INTERNAL_FILENAME);
        if (internalFile.exists()) {
            try (FileInputStream fis = new FileInputStream(internalFile)) {
                String data = readStreamUtf8(fis);
                JSObject ret = new JSObject();
                ret.put("found", true);
                ret.put("data", data);
                call.resolve(ret);
                return;
            } catch (IOException ignored) {
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            String mediaData = readMediaStoreDownload();
            if (mediaData != null) {
                JSObject ret = new JSObject();
                ret.put("found", true);
                ret.put("data", mediaData);
                call.resolve(ret);
                return;
            }
        }

        JSObject ret = new JSObject();
        ret.put("found", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void pickBackupFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "application/json", "text/plain", "*/*" });
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Uri downloadsUri = Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADownload%2FKingdomClash");
            intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, downloadsUri);
        }
        startActivityForResult(call, intent, "onPickBackupResult");
    }

    @ActivityCallback
    private void onPickBackupResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }
        Uri uri = result.getData().getData();
        try (InputStream is = getContext().getContentResolver().openInputStream(uri)) {
            if (is == null) {
                call.reject("Tidak dapat membuka file");
                return;
            }
            String content = readStreamUtf8(is);
            JSObject ret = new JSObject();
            ret.put("cancelled", false);
            ret.put("name", resolveDisplayName(uri));
            ret.put("data", content);
            call.resolve(ret);
        } catch (IOException ex) {
            call.reject("Gagal membaca file cadangan", ex);
        }
    }

    @PluginMethod
    public void saveBackupAs(PluginCall call) {
        String data = call.getString("data");
        String filename = call.getString("filename", BACKUP_FILENAME);
        if (data == null || data.isEmpty()) {
            call.reject("Backup data is empty");
            return;
        }
        pendingSaveData = data;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Uri downloadsUri = Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADownload%2FKingdomClash");
            intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, downloadsUri);
        }
        startActivityForResult(call, intent, "onSaveAsResult");
    }

    @ActivityCallback
    private void onSaveAsResult(PluginCall call, ActivityResult result) {
        String data = pendingSaveData;
        pendingSaveData = null;
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }
        if (data == null) {
            call.reject("Data cadangan tidak ditemukan");
            return;
        }
        Uri uri = result.getData().getData();
        try (OutputStream os = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (os == null) {
                call.reject("Tidak dapat menulis file");
                return;
            }
            os.write(data.getBytes(StandardCharsets.UTF_8));
            os.flush();
            JSObject ret = new JSObject();
            ret.put("cancelled", false);
            ret.put("name", resolveDisplayName(uri));
            call.resolve(ret);
        } catch (IOException ex) {
            call.reject("Gagal menyimpan file cadangan", ex);
        }
    }

    private boolean writeInternalFile(byte[] bytes) {
        File internalFile = new File(getContext().getFilesDir(), INTERNAL_FILENAME);
        try (FileOutputStream fos = new FileOutputStream(internalFile)) {
            fos.write(bytes);
            fos.flush();
            return true;
        } catch (IOException ignored) {
            return false;
        }
    }

    private String writeMediaStoreDownload(byte[] bytes) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "";
        ContentResolver resolver = getContext().getContentResolver();
        Uri existingUri = findOwnedMediaStoreDownload(resolver);

        if (existingUri != null) {
            try (OutputStream os = resolver.openOutputStream(existingUri, "wt")) {
                if (os != null) {
                    os.write(bytes);
                    os.flush();
                    return "Download/KingdomClash/" + BACKUP_FILENAME;
                }
            } catch (Exception ignored) {
                // Fall back to inserting a fresh entry if prior entry is read-only
            }
        }

        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, BACKUP_FILENAME);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/KingdomClash");
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);

        Uri inserted = null;
        try {
            inserted = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (inserted != null) {
                try (OutputStream os = resolver.openOutputStream(inserted, "w")) {
                    if (os != null) {
                        os.write(bytes);
                        os.flush();
                    }
                }
                ContentValues done = new ContentValues();
                done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(inserted, done, null, null);
                return "Download/KingdomClash/" + resolveDisplayName(inserted);
            }
        } catch (Exception ignored) {
            if (inserted != null) {
                try {
                    resolver.delete(inserted, null, null);
                } catch (Exception ignoredDelete) {
                }
            }
        }
        return "";
    }

    private Uri findOwnedMediaStoreDownload(ContentResolver resolver) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null;
        String[] projection = new String[] { MediaStore.MediaColumns._ID };
        String selection = MediaStore.MediaColumns.DISPLAY_NAME + " = ?";
        String[] args = new String[] { BACKUP_FILENAME };
        try (Cursor cursor = resolver.query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, projection, selection, args, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                long id = cursor.getLong(0);
                return ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id);
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private String readMediaStoreDownload() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null;
        ContentResolver resolver = getContext().getContentResolver();
        Uri uri = findOwnedMediaStoreDownload(resolver);
        if (uri == null) return null;
        try (InputStream is = resolver.openInputStream(uri)) {
            if (is != null) {
                return readStreamUtf8(is);
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private String resolveDisplayName(Uri uri) {
        try (Cursor cursor = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                String name = cursor.getString(0);
                if (name != null && !name.isEmpty()) return name;
            }
        } catch (Exception ignored) {
        }
        return BACKUP_FILENAME;
    }

    private static String readStreamUtf8(InputStream is) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[4096];
        int read;
        while ((read = is.read(chunk)) != -1) {
            buffer.write(chunk, 0, read);
        }
        return new String(buffer.toByteArray(), StandardCharsets.UTF_8);
    }
}
