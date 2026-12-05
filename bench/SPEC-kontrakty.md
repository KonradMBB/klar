# Kontrakty i fuzzing: czy Klar łapie błędy logiki przed uruchomieniem? Specyfikacja do akceptacji

**Teza do obalenia:** błędów logiki (pominięty przypadek, zamienione argumenty, pomyłka o jeden, zły operator) dziś nie łapie przed uruchomieniem żaden kompilator ani linter: Klar, `mypy`, ESLint, 0% w obu zestawach mutantów. Kontrakty (`requires` / `ensures`) zapisane przy funkcji i automatycznie sprawdzane na wygenerowanych danych mogą to zmienić. Pytanie brzmi, czy zysk daje **język** (kontrakt to część definicji funkcji), czy samo **polecenie** napisania sprawdzeń, które w Pythonie i TS da się spełnić bibliotekami testów własności.

1. **Fuzzing kontraktów w kompilatorze** (`compiler/fuzz.ts`):
   - przy kompilacji każda czysta funkcja z kontraktem jest wywoływana na kilkuset danych wygenerowanych z typów parametrów;
   - generatory: `Int` (krawędzie 0, ±1, małe i średnie wartości), `Str` (z liter i znaków występujących w literałach tekstowych modułu, plus cyfry i litery, długość 0–8), `List`, rekordy, unie, `Option`, krotki;
   - dane niespełniające `requires` są odrzucane;
   - złamany `ensures` albo zatrzymanie programu (np. dzielenie przez zero, brak ramienia `match`) na danych spełniających `requires` to błąd `E-CONTRACT-01` z konkretnym kontrprzykładem w JSON, np. `transfer(source: {...}, ...)`;
   - stałe ziarno losowania, więc kompilacja jest powtarzalna. Limit czasu na funkcję.
   **Gotowe, gdy** przykłady ze specyfikacji przechodzą, a ~6 zepsutych funkcji z kontraktami daje błąd z kontrprzykładem. Jedno zdanie w §8 specyfikacji: „kompilator sprawdza kontrakty na wygenerowanych danych”.
2. **Odpowiednik w Pythonie i TS:** wariant „z własnościami” dostaje w przewodniku polecenie napisania testów własności, czyli asercji o wyniku dla losowych danych (`hypothesis` w Pythonie, `fast-check` w TS), w ustalonej formie w tym samym pliku. Benchmark uruchamia je w kroku kompilacji, jak fuzzing w Klar. Klar dostaje symetryczne polecenie: „napisz kontrakty `requires` / `ensures`”. Długość poleceń jest podobna we wszystkich językach.
3. **Przebiegi Haiku** (zadania 01–10, 1 próba, do 5 rund): Python z własnościami, TS z własnościami, Klar z kontraktami, razem 30 prób. Wariant „bez polecenia” (pytanie, czy model sam z siebie pisze sprawdzenia) liczę na już zapisanych rozwiązaniach: Py/TS z 4.12 i Klar Haiku z KLAR-PILOT.md, bez nowych kosztów.
4. **Mutanty logiki od niezależnego autora:** świeży Opus mutuje **tylko treść funkcji**, a nie kontrakty, własności ani `examples`. Klasy: pominięty przypadek, zamienione argumenty, pomyłka o jeden (granica), zły operator, zła stała. Po ~5 na zadanie, ten sam błąd w trzech językach.
5. **Pomiar:** dla każdego mutanta, kto go łapie przed uruchomieniem testów zadania. Kolumny:
   - Python bez własności (ten sam kod, własności wycięte; łapie tylko `mypy`);
   - Python z własnościami;
   - TS bez własności;
   - TS z własnościami;
   - Klar bez fuzzingu (kontrakty sprawdzane tylko na `examples`);
   - Klar z fuzzingiem.
   Dodatkowo:
   - ile kontraktów i własności model napisał i jak mocne są (odsetek zabitych mutantów);
   - ile rund kosztowały (fałszywe alarmy własnych sprawdzeń);
   - tokeny.
6. **Raport** `bench/results/KONTRAKTY-PILOT.md` i dopisek do `PODSUMOWANIE.md`.

**Jak czytać wynik:**
- Klar z fuzzingiem wyraźnie lepszy niż Py/TS z własnościami: zysk daje język. To byłby przełom.
- Remis: zysk daje polecenie, a Klar nie wnosi nic ponad biblioteki.
- Wszystko blisko zera: kontrakty pisane przez AI są za słabe, a to też ważny wynik.

**Czego nie robię:** zadań 11–30, dowodzenia kontraktów (SMT), fuzzingu funkcji z efektami, zmian języka poza fuzzingiem i zdaniem w §8.

**Ryzyka:**
- Generatory tekstu mogą słabo trafiać w poprawne dane zadań parsujących (02, 06, 09, 10). Słownik z literałów modułu to częściowa odpowiedź; trafność danych zapiszę w raporcie.
- Haiku może pisać kontrakty, które powtarzają kod. Mutant w kodzie wtedy psuje też „prawdę”, której kontrakt pilnuje, ale mutujemy tylko treść funkcji, więc kontrakt pozostaje niezależny.

**Koszt:** fuzzing i uruchamianie własności ~1 sesja; przebiegi Haiku ok. 2,2 mln tokenów planu; mutanty Opusa ok. 0,3 mln; razem realnie 2–3 sesje.
