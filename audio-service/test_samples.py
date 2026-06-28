#!/usr/bin/env python3
"""
Validasi Fase 0 — uji akurasi audio-service pada sampel WhatsApp nyata.

Tembak /analyze-audio untuk tiap file audio di sebuah folder, cetak tabel
(p_synthetic, label, bahasa, cuplikan transkrip). Bila file dinamai dengan
prefiks ground-truth `real_*` / `fake_*`, hitung akurasi + confusion matrix
agar bisa jadi dasar keputusan gate (lanjut/tidak) — lihat PRD §13 R1.

Pakai:
  python test_samples.py --url https://anggapuspa-bogohack.hf.space --dir ./samples
  python test_samples.py --url <url> --dir <folder> --threshold 0.5

Tidak butuh dependensi eksternal selain `requests`:
  pip install requests
"""
import argparse
import os
import sys
import time

try:
    import requests
except ImportError:
    sys.exit("Butuh 'requests': pip install requests")

AUDIO_EXT = {".ogg", ".opus", ".m4a", ".mp3", ".wav", ".aac", ".flac", ".webm"}


def truth_from_name(name: str):
    """Ground-truth dari prefiks nama file: real_* -> 'real', fake_* -> 'fake'."""
    low = name.lower()
    if low.startswith("real") or low.startswith("asli"):
        return "real"
    if low.startswith("fake") or low.startswith("clone") or low.startswith("sintetis"):
        return "fake"
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True, help="Base URL Space, mis. https://anggapuspa-bogohack.hf.space")
    ap.add_argument("--dir", required=True, help="Folder berisi sampel audio")
    ap.add_argument("--threshold", type=float, default=0.5, help="Ambang p_synthetic -> fake (default 0.5)")
    ap.add_argument("--timeout", type=float, default=120, help="Timeout per request (detik)")
    args = ap.parse_args()

    base = args.url.rstrip("/")

    # Cek kesehatan dulu.
    try:
        h = requests.get(f"{base}/health", timeout=30)
        print(f"/health -> {h.status_code} {h.text[:200]}\n")
    except Exception as e:
        print(f"⚠ /health gagal ({e}). Space mungkin masih boot/download model.\n")

    files = sorted(
        f for f in os.listdir(args.dir)
        if os.path.splitext(f)[1].lower() in AUDIO_EXT
    )
    if not files:
        sys.exit(f"Tak ada file audio di {args.dir} (ext didukung: {sorted(AUDIO_EXT)})")

    print(f"{'file':<28} {'p_syn':>6} {'label':>6} {'truth':>6} {'lang':>5}  transkrip")
    print("-" * 100)

    n = ok = tp = tn = fp = fn = 0
    for name in files:
        path = os.path.join(args.dir, name)
        truth = truth_from_name(name)
        try:
            with open(path, "rb") as fh:
                t0 = time.time()
                r = requests.post(
                    f"{base}/analyze-audio",
                    files={"audio": (name, fh)},
                    timeout=args.timeout,
                )
            dt = time.time() - t0
            if r.status_code != 200:
                print(f"{name:<28} ERR {r.status_code}: {r.text[:60]}")
                continue
            d = r.json()
        except Exception as e:
            print(f"{name:<28} EXC: {e}")
            continue

        p = d.get("p_synthetic")
        p = float(p) if isinstance(p, (int, float)) else float("nan")
        label = "fake" if p >= args.threshold else "real"
        lang = d.get("language", "?")
        tr = (d.get("transcript", "") or "").replace("\n", " ")[:48]
        print(f"{name:<28} {p:>6.2f} {label:>6} {str(truth or '-'):>6} {lang:>5}  {tr}  ({dt:.1f}s)")

        n += 1
        if truth:
            if label == truth:
                ok += 1
            if truth == "fake" and label == "fake": tp += 1
            elif truth == "real" and label == "real": tn += 1
            elif truth == "real" and label == "fake": fp += 1
            elif truth == "fake" and label == "real": fn += 1

    labeled = tp + tn + fp + fn
    print("-" * 100)
    print(f"Total diuji: {n}")
    if labeled:
        acc = ok / labeled * 100
        print(f"Berlabel ground-truth: {labeled}  |  Akurasi: {acc:.1f}%")
        print(f"  TP(fake✓)={tp}  TN(real✓)={tn}  FP(real→fake)={fp}  FN(fake→real)={fn}")
        if tp + fn:
            print(f"  Recall fake (deteksi deepfake): {tp/(tp+fn)*100:.1f}%")
        if tp + fp:
            print(f"  Precision fake: {tp/(tp+fp)*100:.1f}%")
        print("\nGate Fase 0: nilai recall fake + FP rate pada audio WA terkompresi "
              "untuk putuskan lanjut/ganti model (lihat PRD R1).")
    else:
        print("Tak ada file berlabel (real_*/fake_*) — hanya tampilan mentah. "
              "Beri nama file dengan prefiks real_/fake_ untuk hitung akurasi.")


if __name__ == "__main__":
    main()
