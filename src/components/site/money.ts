/** One piece: paise below ₹100, whole rupees above. */
export const unitPrice = (n: number) => (n >= 100 ? '₹' + Math.round(n).toLocaleString('en-IN') : '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const rupees = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
/** Price as shown on the website: with GST unless the studio chose otherwise. */
export const shown = (n: number, gstRate: number, withGst: boolean) => (withGst ? n * (1 + gstRate / 100) : n);
