# Pilotaż „zmień istniejący projekt”: specyfikacja do akceptacji

Cel: sprawdzić, czy zadania typu „wprowadź zmianę w większym, gotowym projekcie” zdejmują sufit. Model musi zrozumieć cudzy kod, zmienić kilka plików i niczego nie zepsuć. Tu lokalność i jawność Klar mogą realnie pomóc.

1. **Projekt bazowy `bench/projects/shop/`** w Pythonie i TS, ~600–800 linii w 6–8 plikach, logicznie identyczny w obu językach. Składam go z gotowych, przetestowanych wzorców: koszyk z promocjami (16), cykl życia zamówienia (17) i księga płatności (11). Spina je jedna funkcja publiczna `run_shop(events)`: zamówienia, płatności, zwroty, raport sald. Do tego pełny zestaw testów regresji, który ma 100% na wzorcu.
2. **3 zmiany**, każda dotyka 2–4 plików i ma wbudowaną pułapkę regresji:
   - Z1: nowy typ promocji („trzecia sztuka najtańsza gratis”). Zmienia kolejność rabatów i zaokrąglenia.
   - Z2: częściowy zwrot pozycji zamówienia. Trzeba przeliczyć rabaty, stan zamówienia i saldo w księdze.
   - Z3: zmiana przekrojowa: limit kredytowy konta, sprawdzany w trzech miejscach naraz.
3. **Format.** Model dostaje wszystkie pliki projektu, opis zmiany i jawne testy nowej funkcji. Oddaje pełne treści plików, które zmienia. Benchmark nakłada je na projekt i uruchamia ukryte testy nowej funkcji oraz całą regresję starych. Zmiany w `task.json` (pole `base`), `lib/core.ts` i `manual.ts` są małe. Stare 30 zadań działa bez zmian.
4. **Nowe metryki:** liczba oblanych testów regresji oraz rozmiar zmiany (zmienione linie). Reszta jak dotąd: rundy, błędy przed uruchomieniem, tokeny.
5. **Kalibracja:** Haiku i Opus × Python i TS × 3 zmiany × 1 próba = 12 prób, każda do 5 rund. **Gotowe, gdy** jest tabela. Decyzja: jeśli Opus myli się (ukryte testy albo regresja) w co najmniej 2 z 6 prób, kierunek wchodzi do benchmarku. Jeśli nie, porzucamy go.
6. **Czego nie robię:** nie zmieniam 30 zadań, nie robię wersji w Klar (to później), nie dopisuję zmian po wynikach.

**Koszt:** najwięcej pracy to projekt i 3 zmiany w dwóch językach, razem z testami (~2 tys. linii). Przebieg to 12 prób subagentów, ~1–1,5 mln tokenów z limitu planu.
