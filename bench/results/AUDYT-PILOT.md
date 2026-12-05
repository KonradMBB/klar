# Pilotaż audytu z podrzuconym błędem (5.12.2026)

Specyfikacja: `bench/SPEC-audyt.md`. Recenzent: Haiku 5.5 (subagent Claude Code), 1 próba na wersję, tylko czytanie kodu. 10 zadań (11, 13, 16, 17, 20, 22, 24, 25, 27, 30) × Python i TS × 3 wersje (wzorzec + 2 wersje z jednym błędem) = 60 recenzji. Wersje z błędem są w `bench/audit/`; każda przechodzi jawne testy i oblewa co najmniej 1 ukryty (`node bench/audit.ts check`).

| Język | Błąd wykryty, dobra linia | Błąd dobrze opisany, zła linia | Przeoczone | Fałszywe alarmy na wzorcu | Tokeny recenzenta (z narzutem CC) | Czas recenzenta |
| --- | --- | --- | --- | --- | --- | --- |
| Python | 19/20 | 1 | 0 | 1/10 | 69 426 | 18 s |
| TypeScript | 19/20 | 1 | 0 | 3/10 | 70 420 | 21 s |

Dwie odpowiedzi „zła linia” trafnie opisują błąd, ale podają nieistniejący numer linii (115 i 85 w plikach po ~30–40 linii). Merytorycznie Haiku znalazł więc **40/40 błędów**.

Fałszywe alarmy (4/20):
- zadanie 24, Python i TS: „usuwa też katalogi, które były puste już przed synchronizacją, a treść mówi o takich, które *stały się* puste”. To uczciwa wątpliwość co do treści, nie pomyłka recenzenta. Przy okazji wyszło, że testy zadania 24 w ogóle nie sprawdzają usuwania pustych katalogów: wersja bez tego kroku przechodzi wszystkie testy;
- zadanie 20, TS: `length` liczy jednostki UTF-16 (emoji = 2);
- zadanie 27, TS: utrata precyzji `Number` przy kwotach powyżej ~15 cyfr.
Dwa ostatnie to pułapki samego TS, których w Pythonie nie ma. Przy 10 wzorcach na język to jednak za mało, żeby wyciągać wniosek.

**Wniosek:** sufit, tak jak przy pisaniu kodu. Błędy w 1–2 liniach, w krótkim kodzie, z precyzyjną treścią zadania, Haiku znajduje w 100% w obu językach, średnio w ~20 s. Zgodnie ze specyfikacją nie dopisuję trudniejszych błędów bez decyzji.

Ograniczenia: 1 próba; recenzent to model, nie człowiek; tokeny i czas zawierają stały narzut Claude Code (~65 tys. tokenów), więc różnice między językami giną w szumie. Kilku subagentów wykonało niepotrzebne wywołania narzędzi (np. odczyt dokumentacji środowiska, próba przerwania sesji, odrzucona przez system); żaden nie czytał repozytorium.
