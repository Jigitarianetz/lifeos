package kg.lifeos.app;

import android.content.Context;
import android.util.Base64;

import org.json.JSONArray;

import java.io.File;
import java.io.FileOutputStream;
import java.util.HashSet;
import java.util.Set;

/** Песни для будильника: копии треков из веб-части, чтобы звонить при закрытом приложении. */
final class Tracks {
    private Tracks() {}

    private static File dir(Context c) {
        File d = new File(c.getFilesDir(), "alarm-tracks");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    static File file(Context c, String id) {
        if (id == null || id.isEmpty() || "melody".equals(id) || !id.matches("[A-Za-z0-9_-]{1,64}")) return null;
        return new File(dir(c), id);
    }

    private static File part(Context c, String id) {
        return file(c, id) == null ? null : new File(dir(c), id + ".part");
    }

    static void begin(Context c, String id) {
        File p = part(c, id);
        if (p != null) p.delete();
    }

    static boolean chunk(Context c, String id, String b64) {
        File p = part(c, id);
        if (p == null) return false;
        try (FileOutputStream out = new FileOutputStream(p, true)) {
            out.write(Base64.decode(b64, Base64.DEFAULT));
            return true;
        } catch (Exception e) {
            android.util.Log.e("LifeOS", "track chunk", e);
            return false;
        }
    }

    /** Файл появляется под своим именем, только когда записан целиком. */
    static boolean end(Context c, String id, String size) {
        File p = part(c, id), f = file(c, id);
        if (p == null || f == null) return false;
        if (!String.valueOf(p.length()).equals(size)) { p.delete(); return false; }
        return p.renameTo(f);
    }

    static void keep(Context c, String json) {
        try {
            JSONArray a = new JSONArray(json);
            Set<String> ids = new HashSet<>();
            for (int i = 0; i < a.length(); i++) ids.add(a.getString(i));
            File[] all = dir(c).listFiles();
            if (all != null) for (File f : all) if (!ids.contains(f.getName())) f.delete();
        } catch (Exception e) {
            android.util.Log.e("LifeOS", "tracks keep", e);
        }
    }
}
