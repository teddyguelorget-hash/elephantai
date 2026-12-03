// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
package org.elephantai.app;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

/**
 * elephantAI 3.0.1.
 * - sélecteur de documents natif (plugin SelecteurDocument) pour importer Cortex depuis Drive / Fichiers ;
 * - clavier : sous Android 15 (targetSdk 35, affichage bord à bord) le clavier ne redimensionne plus la fenêtre toute seule ;
 *   on réserve donc nous-mêmes la place du clavier en bas de l'écran, pour que le champ de phrase reste visible ;
 * - la phrase de passe n'est jamais proposée à l'enregistrement par le gestionnaire de mots de passe / remplissage automatique.
 */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SelecteurDocumentPlugin.class);
        super.onCreate(savedInstanceState);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE | WindowManager.LayoutParams.SOFT_INPUT_STATE_UNCHANGED);

        if (Build.VERSION.SDK_INT >= 35) {
            View racine = findViewById(android.R.id.content);
            ViewCompat.setOnApplyWindowInsetsListener(racine, (v, insets) -> {
                Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                v.setPadding(0, 0, 0, Math.max(0, ime.bottom));
                return insets;
            });
            ViewCompat.requestApplyInsets(racine);
        }
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        }
    }
}
