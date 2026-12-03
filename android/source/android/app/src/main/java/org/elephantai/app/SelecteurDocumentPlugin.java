// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
package org.elephantai.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Sélecteur de documents NATIF (ACTION_OPEN_DOCUMENT) : l'écran Android « Ouvrir depuis » avec le menu ≡ (Drive, Téléchargements, …),
 * plusieurs fichiers possibles, tous types (*&#47;*). Les fichiers choisis sont copiés dans le cache de l'appli (jamais ailleurs) puis
 * la page les lit ; le dossier cache est vidé à chaque nouveau choix. Aucun accès réseau, aucune permission supplémentaire.
 */
@CapacitorPlugin(name = "SelecteurDocument")
public class SelecteurDocumentPlugin extends Plugin {

    @PluginMethod
    public void choisir(PluginCall call) {
        viderCache();
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        if (Boolean.TRUE.equals(call.getBoolean("multiple", true))) intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(call, intent, "resultatChoix");
    }

    @ActivityCallback
    private void resultatChoix(PluginCall call, ActivityResult resultat) {
        if (call == null) return;
        if (resultat.getResultCode() != Activity.RESULT_OK || resultat.getData() == null) {
            JSObject vide = new JSObject();
            vide.put("fichiers", new JSArray());
            call.resolve(vide);
            return;
        }
        final Intent data = resultat.getData();
        final List<Uri> uris = new ArrayList<>();
        ClipData clip = data.getClipData();
        if (clip != null) {
            for (int i = 0; i < clip.getItemCount(); i++) uris.add(clip.getItemAt(i).getUri());
        } else if (data.getData() != null) {
            uris.add(data.getData());
        }
        // copie hors du fil principal (une Cortex fait ~57 Mo)
        new Thread(() -> {
            try {
                File dossier = dossierCache();
                JSArray liste = new JSArray();
                int n = 0;
                for (Uri uri : uris) {
                    String nom = nomDe(uri, "fichier-" + (++n));
                    File sortie = new File(dossier, n + "-" + nom.replaceAll("[^A-Za-z0-9._-]", "_"));
                    long total = 0;
                    try (InputStream in = getContext().getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(sortie)) {
                        if (in == null) throw new IllegalStateException("lecture impossible : " + nom);
                        byte[] tampon = new byte[1 << 16];
                        int lu;
                        while ((lu = in.read(tampon)) > 0) { out.write(tampon, 0, lu); total += lu; }
                    }
                    JSObject o = new JSObject();
                    o.put("nom", nom);
                    o.put("taille", total);
                    o.put("chemin", sortie.getAbsolutePath());
                    liste.put(o);
                }
                JSObject r = new JSObject();
                r.put("fichiers", liste);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Lecture du fichier choisi impossible : " + e.getMessage());
            }
        }).start();
    }

    /** v4 : « Exporter ma base chiffrée » — l'écran Android « Enregistrer sous » (ACTION_CREATE_DOCUMENT : Drive, Téléchargements, carte SD…).
     *  Le fichier reçu est déjà chiffré par la page ; rien n'est envoyé sur le réseau par l'appli. */
    @PluginMethod
    public void enregistrer(PluginCall call) {
        if (call.getString("base64") == null) { call.reject("rien à enregistrer"); return; }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/octet-stream");
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("nom", "cortex.sqlite.gz.enc"));
        startActivityForResult(call, intent, "resultatEnregistrer");
    }

    @ActivityCallback
    private void resultatEnregistrer(PluginCall call, ActivityResult resultat) {
        if (call == null) return;
        if (resultat.getResultCode() != Activity.RESULT_OK || resultat.getData() == null || resultat.getData().getData() == null) {
            JSObject o = new JSObject(); o.put("ok", false); call.resolve(o); return;
        }
        final Uri uri = resultat.getData().getData();
        final String b64 = call.getString("base64");
        new Thread(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
                if (out == null) throw new IllegalStateException("destination illisible");
                byte[] octets = android.util.Base64.decode(b64, android.util.Base64.NO_WRAP);
                out.write(octets);
                JSObject o = new JSObject(); o.put("ok", true); o.put("taille", octets.length); call.resolve(o);
            } catch (Exception e) {
                call.reject("Écriture impossible : " + e.getMessage());
            }
        }).start();
    }

    // v4.0.3 : la page appelle vider() dès la fin de l'import : les copies en clair des exports ne restent pas dans le cache
    @PluginMethod
    public void vider(PluginCall call) {
        viderCache();
        call.resolve();
    }

    private File dossierCache() {
        File d = new File(getContext().getCacheDir(), "import-cortex");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    private void viderCache() {
        File[] fs = dossierCache().listFiles();
        if (fs != null) for (File f : fs) //noinspection ResultOfMethodCallIgnored
            f.delete();
    }

    private String nomDe(Uri uri, String defaut) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.isEmpty()) return n;
            }
        } catch (Exception ignore) { /* nom par défaut */ }
        return defaut;
    }
}
