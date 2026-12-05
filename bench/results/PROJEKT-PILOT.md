# Pilotaż „zmień istniejący projekt” (5.12.2026)

Specyfikacja: `bench/SPEC-projekt.md`. Projekt bazowy: `bench/projects/shop/` (sklep: ceny z promocjami, cykl życia zamówienia, księga kont), README + 8 plików, 231 linii w Pythonie i 260 w TS, 13 scenariuszy regresji. Zmiany: 31 (promocja „najtańsza sztuka gratis”), 32 (zwrot części towaru), 33 (limity kredytowe). Rozwiązujący: subagenci Claude Code, Haiku 5.5 i Opus 5.5, po 1 próbie, bez uruchamiania kodu.

| Model | Język | Rozwiązane w 1. rundzie | Ukryte testy nowej funkcji | Próby z zepsutą regresją | Średnio zmienionych linii | Prompt (tokeny, szac.) | Kod (tokeny, szac.) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Haiku | Python | 3/3 | 100% | 0/3 | 33 | 8 980 | 1 146 |
| Haiku | TypeScript | 3/3 | 100% | 0/3 | 51 | 9 947 | 1 567 |
| Opus | Python | 3/3 | 100% | 0/3 | 42 | 8 980 | 1 387 |
| Opus | TypeScript | 3/3 | 100% | 0/3 | 43 | 9 947 | 1 615 |

**Wniosek:** sufit. Opus pomylił się w 0 z 6 prób (próg ze specyfikacji: co najmniej 2), Haiku też w 0 z 6. Według kryterium kierunek odpada w tej formie.

Jedyna różnica między językami, która się powtarza: TS kosztuje ~10% więcej tokenów w prompcie i ~15–35% więcej w kodzie (dłuższy zapis typów). To dotyczy rozmiaru, nie poprawności.

Odstępstwo od specyfikacji: projekt ma ~250 linii zamiast planowanych 600–800. Większy projekt mógłby dać inny wynik, ale ani jedna próba nie była blisko błędu (wszystkie w 1. rundzie, zero regresji), więc samo podwojenie rozmiaru raczej nie wystarczy.

Ograniczenia: 1 próba na kombinację; subagent ma instrukcje Claude Code i nieograniczony czas na myślenie; tokeny promptu i kodu to szacunek (znaki / 3).
