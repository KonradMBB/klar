# Pilotaż audytu z podrzuconym błędem: specyfikacja do akceptacji

Cel: zastępcza miara „czasu audytu”, czyli jak łatwo sprawdzający znajduje błąd w kodzie w danym języku. Ludzi teraz nie mierzymy. Recenzentem jest model (Haiku), więc to przybliżenie, nie wynik dla człowieka.

1. **Kod do recenzji.** 10 zadań z kalibracji (11, 13, 16, 17, 20, 22, 24, 25, 27, 30) × Python i TS × 3 wersje: wzorzec bez zmian oraz 2 wersje z jednym podrzuconym błędem. To 60 recenzji (20 poprawnych, 40 z błędem). Błędy wprowadzam ręcznie, zmieniając 1–2 linie: granica `<`/`<=`, kolejność sprawdzeń, zaokrąglenie, pominięty przypadek brzegowy, sortowanie. W Pythonie i TS to ten sam błąd logiczny. Każda wersja z błędem musi przechodzić wszystkie jawne testy i oblewać co najmniej 1 ukryty; sprawdza to automat. Opis błędu (plik, linia, na czym polega) leży w `meta.json`, którego recenzent nie widzi.
2. **Narzędzie `bench/audit.ts`:** `check` sprawdza warunek z punktu 1. `prepare <dir>` tworzy 60 promptów: treść zadania i kod, bez informacji, czy jest w nim błąd. `score <dir>` czyta odpowiedzi w formacie `{"verdict": "ok" | "bug", "file", "line", "reason"}` i liczy wyniki.
3. **Recenzja:** subagent Haiku, 1 próba na wersję. Nie uruchamia kodu i nie czyta repozytorium. Tokeny i czas zapisuję jak w trybie ręcznym (`usage.json`).
4. **Metryki** (osobno Python i TS): odsetek wykrytych błędów (werdykt `bug` i linia w zakresie ±2 od prawdziwej), fałszywe alarmy na wzorcach, średnie tokeny i czas recenzenta.
5. **Wynik:** `bench/results/AUDYT-PILOT.md` z tabelą. **Gotowe, gdy** tabela jest dla obu języków. Jeśli wykrycie w obu językach wynosi co najmniej 90%, to też sufit: zgłaszam to od razu i nie dopisuję kolejnych błędów.
6. **Czego nie robię:** nie zmieniam zadań, nie generuję błędów automatycznie, recenzent nie dostaje testów.

**Koszt:** 60 subagentów Haiku po ~80 tys. tokenów (głównie stały narzut Claude Code), łącznie ~5 mln tokenów Haiku z limitu planu, bez opłat.
