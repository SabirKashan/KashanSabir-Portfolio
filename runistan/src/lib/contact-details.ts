/**
 * True when a text holds an email address or a phone number, also with Urdu digits.
 * The database has the same test in private.has_contact_details, and that one decides.
 */
export function hasContactDetails(text: string): boolean {
  const plain = text
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
  return [
    /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+/i,
    /(\+|\b00)[0-9]{1,3}[ .-]?[0-9]{2,4}[ .-]?[0-9]{3}[ .-]?[0-9]{3,5}/,
    /\b0[0-9]{2,3}[ .-]?[0-9]{3}[ .-]?[0-9]{3,5}\b/,
    /\b92[ .-]?3[0-9]{2}[ .-]?[0-9]{3}[ .-]?[0-9]{4}\b/,
  ].some((pattern) => pattern.test(plain));
}
