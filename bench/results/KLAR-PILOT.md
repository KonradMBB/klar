# Pilotaż Klar (5.12.2026)

Specyfikacja: `compiler/SPEC.md`. Kompilator: minimalny Klar → JS, bez sprawdzania typów (`compiler/`). Model: Haiku 5.5, tryb ręczny z subagentami, zadania 01–10, 1 próba, do 5 rund. Subagent widział tylko swój prompt: `spec/klar-core.md` + dopisek `bench/guides/klar.md` + zadanie. Wyniki: `2026-12-05T05-53-53-manual-klar-haiku.jsonl`, rozwiązania: `manual-solutions/*-klar-r1.klar`.

| Wariant | Rozwiązane w 1. rundzie | Ukryte testy | Prompt (tokeny, szac.) | Kod rozwiązania (tokeny, szac.) |
| --- | --- | --- | --- | --- |
| Klar (Haiku) | 10/10 | 147/147 (100%) | 5 028 | 398 |
| Python | – | – | 4 181 | 500* |
| TypeScript | – | – | 4 259 | 503* |

\* Python i TS na zadaniach 01–10 pochodzą z przebiegu z 4.12 (`2026-12-04T22-27-01-manual.jsonl`, subagent bez zapisanego modelu, też 10/10 w 1. rundzie). Haiku nie ma przebiegu Py/TS na 01–10. Ma za to 10/10 w 1. rundzie w obu językach na trudniejszych zadaniach 11–30 (KALIBRACJA.md). Dlatego nie dopłacałem za powtórkę.

**Wniosek:** Klar nie wypada gorzej. Haiku nauczył się języka z ~4 tys. tokenów specyfikacji i rozwiązał wszystko za pierwszym razem, bez ani jednego błędu kompilacji. Kryterium ze specyfikacji (≥ 9/10 przy podobnej liczbie rund) jest spełnione. To znowu sufit: pomiar pokazuje, że Klar da się pisać bez danych treningowych. Nie pokazuje, że Klar jest lepszy.

Obserwacje:
- 4 z 10 rozwiązań mają z własnej inicjatywy blok `examples`. Wszystkie przeszły, bo fałszywy przykład zatrzymałby kompilację.
- Prompt Klar jest o ~18–20% dłuższy, bo do specyfikacji dochodzi dopisek o granicy JSON. Kod wyszedł krótszy (~400 wobec ~500 tokenów), ale Py/TS pisał inny model, więc to słabe porównanie.
- Haiku napisał `Map.keys(map: counts)`, czyli nazwany pojedynczy argument. Kompilator to przyjmuje, ale reguła wywołań w specyfikacji (§4) mówi, że jeden argument podaje się pozycyjnie. Z kolei §3 i §4 same używają `Circle(radius: 2.5)`. To niespójność specyfikacji do poprawienia: albo „jeden argument: pozycyjnie albo z nazwą”, albo usunąć nazwy z przykładów.
- Narzut subagenta: ~69 tys. tokenów na zadanie (stały narzut Claude Code), ~8–25 s.

Ograniczenia: 1 próba; zadania 01–10 są najprostsze; tokeny to szacunek (znaki / 3); bez sprawdzania typów nie mierzymy „błędów złapanych przed uruchomieniem”.
