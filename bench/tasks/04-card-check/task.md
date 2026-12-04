Check whether a payment card number is valid.

Input: `number` (string). Return `true` or `false`.

The number is valid when all of these hold:
1. After removing all space characters (`" "`), only ASCII digits `0`–`9` remain.
2. The remaining digits number between 12 and 19 inclusive.
3. The digits pass the Luhn check: going from the rightmost digit to the left, double every second digit (the second from the right, the fourth from the right, and so on); if a doubled value is greater than 9, subtract 9 from it; sum all digits (doubled and not doubled). The number passes if the sum is divisible by 10.

Any other character (dash, tab, letter, sign) makes the number invalid.
