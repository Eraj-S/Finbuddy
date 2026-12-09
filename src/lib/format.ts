export const CAD = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
export const CAD0 = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
export const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MFULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-10" -> "Oct", or "October 2026" when full. */
export const monthLabel = (k: string, full = false) => {
  const [y, m] = k.split("-");
  return full ? `${MFULL[+m - 1]} ${y}` : MN[+m - 1];
};
export const monthName = (k: string) => MFULL[+k.slice(5, 7) - 1];
export const shortDate = (d: string) => `${MN[+d.slice(5, 7) - 1]} ${+d.slice(8)}`;
