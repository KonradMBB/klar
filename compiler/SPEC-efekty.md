# Efekty (`uses`) i zadania 21–30 w Klar: specyfikacja do akceptacji

Cel: sprawdzić najbardziej charakterystyczny pomysł Klar, czyli „z sygnatury widać, czego funkcja dotyka, a kompilator to egzekwuje”, na zadaniach z plikami, czasem, losowością i wypisywaniem.

1. **Biblioteka z efektami** (zmiana `spec/klar-core.md` §9 i §11, ~500–600 tokenów):
   - `Fs`: `readText`, `writeText` (tworzy brakujące katalogi), `appendText`, `list` (nazwy w katalogu, posortowane), `walk` (wszystkie pliki pod katalogiem, ścieżki względne z `/`), `exists`, `isDir`, `makeDir`, `copy`, `remove` (plik albo pusty katalog). Błędy to unia `IoError` = `NotFound | IsDirectory | NotDirectory | NotEmpty | Failed(message)`.
   - `Clock.now() -> Int` (milisekundy) i `Clock.sleep(ms)`. Specyfikacja mówiła dotąd `Instant`, ale ten typ nie miał żadnych operacji, więc zastępuję go liczbą milisekund.
   - `Random.int(from, to)` (obie granice włącznie), `Console.print(text)`.
   - `Json`: wbudowana unia `JNull | JBool(Bool) | JInt(Int) | JDec(Dec) | JStr(Str) | JList(List<Json>) | JObj(List<(Str, Json)>)`, `Json.parse(text) -> Option<Json>`, `Json.write(value, indent) -> Str` (format jak `JSON.stringify(v, null, indent)`). Kolejność kluczy jest zachowana.
2. **Sprawdzanie efektów w kompilatorze:**
   - funkcja, która woła funkcję z efektem, musi mieć w `uses` ten sam albo szerszy efekt (`E-EFFECT-01`, z gotową poprawką: co dopisać do `uses`);
   - ścieżki w `Fs.read("logs/")` i `Fs.write(...)`: katalog zakończony `/` obejmuje wszystko pod nim, a `"./"` cały katalog roboczy. Ścieżkę podaną literałem kompilator sprawdza od razu (`E-EFFECT-02`), a składaną w trakcie działania sprawdza runtime;
   - `examples` mogą wołać tylko funkcje czyste (`E-EFFECT-03`);
   - lambdy korzystają z efektów funkcji, w której powstały. Uczciwe ograniczenie wersji 1: typ funkcji (`fn(Int) -> Int`) nie niesie efektów, więc lambdę z efektem da się przekazać do funkcji czystej. Opiszę to w raporcie jako znaną dziurę.
   **Gotowe, gdy** ~12 nowych zepsutych fragmentów (brak efektu w `uses`, za wąska ścieżka, efekt w `examples`, zapis poza katalogiem…) daje właściwy błąd, a dobre programy z efektami się kompilują.
3. **Uprawnienia w działaniu:** program ma tylko to, co zadeklarowała funkcja wywołana z zewnątrz (w benchmarku to ona pełni rolę `main`). Ścieżki są względne wobec katalogu roboczego. `..` i ścieżki bezwzględne są zabronione. Próba wyjścia poza uprawnienia zatrzymuje program z numerem linii.
4. **Podpięcie do benchmarku:** w Klar efekty nie przychodzą parametrami. Funkcja z zadania 22 ma postać `fn allowRequests(clients: List<Str>, capacity: Int, refillMs: Int) -> Result<List<Bool>, RateError> uses [Clock]`, a zadania plikowe nie mają parametru `root`. Runner podstawia zegar, losowanie, wypisywanie i katalog roboczy z testów (`$clock`, `$rng`, `$print`, `$sleep`, `$root`) do runtime Klar. Do tego dochodzą sygnatury `klar` w `task.json` zadań 21–30 i dopisek w `bench/guides/klar.md` o tym, jak test podaje efekty.
   **Gotowe, gdy** moje wzorcowe rozwiązania w Klar dla 21–30 przechodzą 100% ukrytych testów, łącznie ze sprawdzaniem plików po wykonaniu i liczby wywołań zegara i losowania. 01–10, Python i TS bez zmian.
5. **Pomiar:** Haiku, zadania 21–30, wariant Klar, 1 próba, do 5 rund. Porównanie z Haiku Py/TS tam, gdzie wyniki już są (22, 24, 25, 27, 30, z KALIBRACJA.md). Raport: `bench/results/EFEKTY-PILOT.md`, czyli rozwiązane, rundy, błędy kompilacji (osobno błędy efektów) i tokeny.
6. **Czego nie robię:** `Net`, `Env`, `Unsafe`, efektów w typach funkcji, dokładnego `Dec`, modułów i `import`, zadań 11–20 i 31–33 w Klar.

**Konsekwencja, którą trzeba zaakceptować:** specyfikacja Klar urośnie z ~4,0 do ~4,6 tys. tokenów, czyli nadal poniżej limitu 5 tys. Przewodniki Python i TS (~3,7 tys.) wypadną wtedy poza kontrolę ±15% długości (ok. −20%). Nie dopisuję im sztucznie tekstu. Klar dostaje po prostu dłuższy kontekst, co w pomiarze tokenów działa na jego niekorzyść. Odnotuję to w `spec:check` i w raporcie.

**Koszt:** kompilator i runtime ~800–1000 linii, 10 rozwiązań wzorcowych w Klar (zadania plikowe są najdłuższe). Realnie 2–3 sesje. Przebieg Haiku to ~0,7 mln tokenów planu.
