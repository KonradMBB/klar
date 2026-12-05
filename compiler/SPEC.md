# Minimalny transpiler Klar → JS: specyfikacja do akceptacji

Cel: sprawdzić tanio, czy model piszący w Klar (zna go tylko ze `spec/klar-core.md`) **nie wypada gorzej** niż w Pythonie i TS, i ile kosztuje w tokenach. Bez sprawdzania typów: to ma odpowiedzieć na pytanie, czy w ogóle warto budować pełny etap 3.

Technologia: TypeScript uruchamiany wprost przez Node 22, tak jak reszta `bench/`. Bez nowych zależności. Wynik transpilacji to zwykły moduł JS, więc uruchamia go ten sam mechanizm co rozwiązania TS.

1. **Parser** (`compiler/parse.ts`): cała składnia z `klar-core.md`, czyli typy, rekordy, unie, `fn`, lambdy, `let/var`, `if/else if`, `for`, `match` (wzorce z sekcji 6), operatory razem z `?`, `requires/ensures`, `examples`. Sprawdza też to, co widać bez typów: regułę nazwanych argumentów, niezdefiniowane nazwy, przypisanie do `let`, `var` poza funkcją, brak `return` na końcu ścieżki.
   **Gotowe, gdy** przykład z sekcji 14 się parsuje, a 10 celowo zepsutych fragmentów daje błąd w JSON (`code`, `where`, `problem`) z dobrym numerem linii.
2. **Generator i runtime** (`compiler/emit.ts`, `compiler/runtime.ts`): Klar → moduł JS. `Int` i `Dec` to liczby JS (`/` obcina do zera). `==` porównuje strukturalnie. `requires`/`ensures` są sprawdzane w działaniu. Biblioteka standardowa z sekcji 11 bez efektów. Bloki `examples` uruchamiają się przy kompilacji, a fałszywa linia to błąd kompilacji.
   **Gotowe, gdy** przykłady z sekcji 4, 6, 8 i 14 przechodzą, łącznie z `examples`.
3. **Granica JSON dla benchmarku** (dopisek do przewodnika `bench/guides/klar.md` = `klar-core.md` + ~1 strona):
   - rekord ↔ obiekt; nazwy pól **dokładnie jak w zadaniu** (np. `balance_cents`), tak jak w przewodniku TS;
   - krotka ↔ tablica, `List` ↔ tablica, `Option`: `Some(x)` ↔ `x`, `None` ↔ `null`;
   - `Result` ↔ `{ok: true, value}` / `{ok: false, error}`;
   - wariant bez pól ↔ napis wielkimi literami (`InvalidAmount` ↔ `"INVALID_AMOUNT"`), więc błędy z zadań są zwykłą unią.
4. **Podpięcie do benchmarku:** wariant `klar` w `lib/core.ts` (`ext: .klar`, kompilacja = transpiler, błędy kompilacji liczą się jak `tsc`), sygnatury `klar` w `task.json` zadań 1–10, `spec:check` liczy długość nowego przewodnika. Python i TS bez zmian, zadania 11–33 nie dostają wersji Klar.
   **Gotowe, gdy** wzorcowe `ref.klar` dla zadań 1–10 przechodzą 100% ukrytych testów w `npm run bench`. To jednocześnie dowód, że Klar wystarcza do tych zadań.
5. **Pomiar:** Haiku, zadania 1–10, wariant `klar`, 1 próba, do 5 rund, tryb ręczny z subagentami jak dotąd. Python i TS biorę z istniejącego przebiegu Haiku (`…manual-haiku.jsonl`), żeby nie płacić drugi raz. Wynik w `bench/results/KLAR-PILOT.md`: rozwiązane, rundy, błędy kompilacji, tokeny.
   **Decyzja:** jeśli Klar rozwiąże ≥ 9/10 przy podobnej liczbie rund, idziemy w pełny etap 3 (typy i efekty). Jeśli wyraźnie gorzej, spisujemy, na czym model się potyka (składnia, biblioteka, reguły), i poprawiamy spec przed czymkolwiek innym.
6. **Czego nie robię:** sprawdzania typów i wyczerpania `match`, efektów (`uses`), modułów i `import`, `klar fmt`, dokładnego `Dec` (zadania 1–10 mają same liczby całkowite), wariantów z polami na granicy JSON, zadań 11–33 w Klar.

**Uczciwe zastrzeżenie:** bez sprawdzania typów Klar traci główny atut, czyli „błędy złapane przed uruchomieniem”. Ten pomiar mówi tylko, czy model umie pisać w Klar z samej specyfikacji. Nie mówi, czy Klar jest lepszy.

**Koszt:** ~1200–1500 linii (parser to połowa) plus 10 rozwiązań wzorcowych. Realnie 2–3 sesje. Sam przebieg to 10 prób Haiku, ~0,3–0,5 mln tokenów.
