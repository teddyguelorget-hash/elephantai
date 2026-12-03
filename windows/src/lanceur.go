// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI-v4.exe : lance le Python embarqué et le serveur local elephantAI v4 (dossier propre à la v4, ne lit aucune ancienne version).
// La clé Cortex n'est jamais embarquée dans cet exécutable.
package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

func msg(texte string) {
	user32 := syscall.NewLazyDLL("user32.dll")
	proc := user32.NewProc("MessageBoxW")
	titre, _ := syscall.UTF16PtrFromString("elephantAI V4")
	corps, _ := syscall.UTF16PtrFromString(texte)
	proc.Call(0, uintptr(unsafe.Pointer(corps)), uintptr(unsafe.Pointer(titre)), 0x10)
}

func contient(args []string, fragment string) bool {
	for _, a := range args {
		if strings.Contains(a, fragment) {
			return true
		}
	}
	return false
}

func main() {
	exe, err := os.Executable()
	if err != nil {
		msg("Impossible de trouver le dossier d'elephantAI.")
		os.Exit(1)
	}
	racine, err := filepath.Abs(filepath.Dir(exe))
	if err != nil {
		msg("Impossible de trouver le dossier d'elephantAI.")
		os.Exit(1)
	}
	pyw := filepath.Join(racine, "python", "pythonw.exe")
	py := filepath.Join(racine, "python", "python.exe")
	script := filepath.Join(racine, "lib", "elephantai_pc.py")
	if _, err := os.Stat(script); err != nil {
		msg("Fichier manquant : lib\\elephantai_pc.py\nRéinstalle elephantAI à partir de l'archive.")
		os.Exit(1)
	}
	// Pour un test en ligne de commande, python.exe (console) est plus lisible.
	oneshot := contient(os.Args[1:], "--etat")
	interprete := pyw
	if oneshot {
		interprete = py
	}
	if _, err := os.Stat(interprete); err != nil {
		interprete = py
	}
	if _, err := os.Stat(interprete); err != nil {
		msg("Python embarqué introuvable (dossier python\\).\nRéinstalle elephantAI à partir de l'archive.")
		os.Exit(1)
	}

	dossierJournal := "elephantAI-v4" // dossier propre à la v4
	journalDir := filepath.Join(os.Getenv("LOCALAPPDATA"), dossierJournal, "journal")
	_ = os.MkdirAll(journalDir, 0700)
	journal := filepath.Join(journalDir, "lancement.log")
	logf, err := os.OpenFile(journal, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0600)
	if err != nil {
		logf = nil
	}
	if logf != nil {
		defer logf.Close()
	}

	args := append([]string{script}, os.Args[1:]...)
	cmd := exec.Command(interprete, args...)
	cmd.Dir = racine
	if oneshot {
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr
	} else if logf != nil {
		cmd.Stdout = logf
		cmd.Stderr = logf
		cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	}
	if err := cmd.Start(); err != nil {
		msg("Impossible de lancer elephantAI.\nDétails dans :\n" + journal + "\n" + err.Error())
		os.Exit(1)
	}
	if oneshot {
		err := cmd.Wait()
		if err != nil {
			if ee, ok := err.(*exec.ExitError); ok {
				os.Exit(ee.ExitCode())
			}
			os.Exit(1)
		}
		os.Exit(0)
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	select {
	case err := <-done:
		detail := ""
		if err != nil {
			detail = "\n" + err.Error()
		}
		msg("elephantAI s'est arrêté tout de suite.\nOuvre le fichier journal :\n" + journal + detail)
		os.Exit(1)
	case <-time.After(2 * time.Second):
	}
}
