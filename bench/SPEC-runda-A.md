# Runda „czy przewagę Klar da się podrobić”: specyfikacja do akceptacji

Plan pochodzi z interpretacji `PODSUMOWANIE.md` przez Claude chat (punkty 1–4) i z decyzji użytkownika: prawdziwe lintery, efekty w typach funkcji, niezależny autor mutantów Opus, powtórka pilotażu.

1. **TS-A i Py-A w pomiarze mutantów** (`bench/mutants.ts` dostaje 5 kolumn: Python, Py-A, TS, TS-A, Klar):
   - **TS-A:** `tsc --strict` + `noUncheckedIndexedAccess`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, plus ESLint z presetem `typescript-eslint` `strictTypeChecked`, regułami `switch-exhaustiveness-check` i `no-unused-expressions` oraz zakazem użycia efektów z pominięciem parametrów (`Date`, `Math.random`, `console`, `node:fs` poza funkcjami, które je dostają). Zakaz efektów to przyzwoita konfiguracja zespołu, który pilnuje efektów;
   - **Py-A:** `mypy --strict` + `--warn-unreachable` + `--extra-checks`, plus `ruff` z grupami F, B (m.in. bezużyteczne wyrażenie), RET (brak `return`), PL i zakazem API efektów (`TID251`: `time`, `random`, `datetime.now`, `print`, `open`);
   - jeśli czysty kod bazowy narusza regułę lintera, poprawiam bazę minimalnie, tak jak zrobiłby zespół, i zapisuję to. Reguł nie wyłączam, chyba że są czysto stylistyczne (opisane w raporcie).
   **Gotowe, gdy** wszystkie bazy przechodzą wszystkie 5 sprawdzeń czysto, a tabela 49 mutantów ma 5 kolumn. To odpowiada na pytanie, czy przewagę Klar da TS lub Python z dobrymi linterami.
2. **Łatka w języku: efekty w typach funkcji.**
   - Zapis `fn(Str) -> () uses [Console]` (zmiana §4 i §9 specyfikacji, ~60 tokenów).
   - Wartość z efektami (lambda albo funkcja nazwana) pasuje tylko do parametru, którego typ te efekty deklaruje (`E-EFFECT-05`).
   - Wywołanie parametru o typie z efektami wymaga ich w `uses` funkcji wołającej.
   - `List.map`, `filter`, `fold` i `sortBy` przekazują efekty lambdy funkcji wołającej.
   **Gotowe, gdy** dotychczasowy przykład dziury daje błąd, ~6 nowych testów przechodzi, a wszystkie rozwiązania Klar (wzorce i Haiku) nadal się kompilują albo zmiana jest opisana.
3. **Nowa klasa mutantów „ukryty efekt”** na zadaniach 21–30:
   - czysta funkcja pomocnicza sięga wprost po zegar, losowanie lub wypisywanie zamiast dostać je przez parametr albo `uses`;
   - zapis trafia poza dozwolony katalog;
   - wywołanie efektu w ścieżce błędu, której treść zadania zabrania.
   Bazy: rozwiązania wzorcowe Py/TS dla 21–30 i rozwiązania Klar Haiku z pilotażu efektów. Po 1–2 mutanty na zadanie, każdy w trzech językach.
4. **Niezależny autor mutantów.** Świeży subagent Opus dostaje klasy błędów (8 dotychczasowych + „ukryty efekt”), kod bazowy w trzech językach, `spec/klar-core.md` (żeby pisał poprawny Klar) i format `mutants.json`. Nie widzi kompilatora, moich mutantów ani wyników. Pisze własny zestaw (~5 na klasę), a ja uruchamiam go bez poprawiania treści. Mutanty, które się nie stosują (np. „znajdź” nie występuje w kodzie), odrzucam i liczę osobno.
   **Gotowe, gdy** tabela 5 kolumn istnieje osobno dla moich mutantów i dla mutantów Opusa.
5. **Formatter `klarc fix` i powtórka pilotażu.** Kompilator dostaje polecenie, które mechanicznie poprawia regułę wywołań: usuwa nazwę pojedynczego argumentu i dopisuje nazwy parametrów do wywołań z 2+ argumentami podanymi pozycyjnie (gdy funkcja jest znana). Benchmark uruchamia je przed kompilacją, jak `gofmt`. Wyniki zapisuje osobno: ile poprawek nałożył. §13 specyfikacji dostaje jedno zdanie, że `klar fmt` to robi. Potem nowy przebieg Haiku na 21–30, 1 próba, porównanie rund z EFEKTY-PILOT.md.
6. **Raport** `bench/results/RUNDA-A.md` z tabelami 5 kolumn dla obu autorów mutantów, wynikiem klasy „ukryty efekt” i powtórką pilotażu. `PODSUMOWANIE.md` dostaje dopisek z nowymi wnioskami.

**Czego nie robię:** zejścia z sufitu (słabe testy, długie utrzymanie kodu), nowych zadań, zmian w języku poza łatką z punktu 2 i zdaniem o formatterze.

**Ryzyko do zaakceptowania:** konfigurację TS-A i Py-A wybieram ja. Przeciwwaga: biorę gotowe presety (`strictTypeChecked`, grupy reguł ruff), a pełną konfigurację zapisuję w repozytorium i w raporcie, żeby dało się ją podważyć.

**Koszt:** lintery i poprawki baz ~1 sesja; łatka w języku i „ukryty efekt” ~1 sesja; Opus ~0,3 mln tokenów; formatter i powtórka Haiku ~0,8 mln tokenów. Realnie 3–4 sesje.
