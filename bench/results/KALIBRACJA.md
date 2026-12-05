# Kalibracja zadań 11–30 (4.12.2026)

Darmowy przebieg przez subagentów Claude Code (każdy widział tylko swój prompt). 10 zadań: 11, 13, 16, 17, 20, 22, 24, 25, 27, 30. Python i TypeScript, Haiku 5.5 i Opus 5.5, po 1 próbie.

| Model | Wariant | Rozwiązane (jawne testy) | Wszystkie ukryte | Ukryte testy | Średnio rund |
| --- | --- | --- | --- | --- | --- |
| Haiku | Python | 10/10 | 9/10 | 99% | 1,0 |
| Haiku | TypeScript | 10/10 | 10/10 | 100% | 1,0 |
| Opus | Python | 10/10 | 10/10 | 100% | 1,0 |
| Opus | TypeScript | 10/10 | 10/10 | 100% | 1,0 |

Jedyny błąd: Haiku, Python, zadanie 24, przypadek, w którym w `dst` stoi katalog `n.txt`, a w `src` plik `n.txt`. Treść zadania wymienia kopiowanie przed usuwaniem i nie mówi, co zrobić w takim konflikcie. Ten test jest więc wątpliwy i do poprawy: albo dopisać regułę do treści, albo usunąć przypadek.

**Wniosek:** efekt sufitu się utrzymuje. Przy jasno opisanych zadaniach do kilkuset linii obecne modele trafiają za pierwszym razem w obu językach, więc metryki „iteracje” i „błędy złapane przed uruchomieniem” nie mają czego mierzyć.

Ograniczenia: 1 próba zamiast 5; subagent ma dodatkowe instrukcje Claude Code i nieograniczony czas na myślenie; tokeny to szacunek.

## Poprawka zadania 24 (5.12.2026)

Do treści zadania 24 dopisano regułę: gdy ścieżka jest katalogiem po jednej stronie, a plikiem po drugiej, strona docelowa ustępuje (pliki w niej to akcje `delete`, potem `copy`). Ukryty test zostaje. Wzorce Python i TS: 100%. Powtórka Haiku, Python, zadanie 24: rozwiązane w 1 rundzie, ukryte 7/7 (`2026-12-05T02-32-37-manual-haiku24.jsonl`). Subagent zgłosił 82 115 tokenów i 55 s; szacunek samego promptu i odpowiedzi to ~5,8 tys. Resztę stanowi stały narzut Claude Code.
