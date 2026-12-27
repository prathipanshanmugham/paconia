/** Store policies (needed for Razorpay activation). Review the wording with your CA/lawyer before going live. */
export const POLICIES: Record<string, { title: string; body: (b: { legalName: string; tradeName: string; email: string; phone: string; address: string; city: string; pincode: string }) => [string, string][] }> = {
  terms: {
    title: 'Terms',
    body: (b) => [
      ['Who we are', `${b.tradeName} is a brand of ${b.legalName}, ${b.address}, ${b.city} ${b.pincode}, Tamil Nadu. By ordering on this website you agree to these terms.`],
      ['Made to order', 'Everything we sell is made to your choices. The price shown at checkout is the full price, with GST at the rate for each product.'],
      ['Your photos, logos and words', 'You confirm that you own them or have permission to use them. We do not print anything unlawful or offensive.'],
      ['Proofs', 'For printed, cut and engraved products we send a proof, and we start only after you approve it. Please check spelling, numbers, sizes and layout. A photo frame is made exactly as you set it on the screen, so your confirmation at the time of ordering is your approval.'],
      ['Colour and size', 'Printed colours can differ slightly from your screen and between print runs. Cutting can vary by up to 1 mm. Wood is a natural material, so its grain and shade vary. On large runs the quantity can vary by up to 2%, and we bill only for what we deliver.'],
      ['Time', 'The days shown are working days (Monday to Saturday). They start when you have approved the proof and the payment has arrived, or your account order is confirmed. Courier time is extra.'],
      ['Payment', 'You can pay by the ways shown at checkout. An unpaid website order closes by itself after 7 days. Business customers with an account pay by the due date on the invoice.'],
      ['Responsibility', 'Our responsibility for any order is limited to the amount paid for that order. We are not responsible for losses from delays, or for errors in a proof you approved.'],
      ['Law', 'These terms follow the laws of India. Courts at Erode, Tamil Nadu have jurisdiction.'],
      ['Contact', `${b.email}, ${b.phone}`],
    ],
  },
  privacy: {
    title: 'Privacy',
    body: (b) => [
      ['What we keep', 'Your name, mobile number, email, delivery address, business name and GSTIN if you give them, and the photos and files you send. Card and UPI details are entered with the payment company and never reach us.'],
      ['Why', 'To make and deliver your order, send you proofs and updates, give you GST bills and keep the records the law asks for.'],
      ['Your photos', 'Your photos are seen only by you and our team, and are used only to make your order. We never use them in advertising without asking you. Ask us to delete them at any time.'],
      ['Your order link', 'Each order has its own private link. Anyone you share it with can see the order, so share it only with people you trust.'],
      ['Who else sees your details', 'The courier who delivers your order, the payment company, and our accountant and the tax authorities where the law asks. We do not sell your data.'],
      ['Cookies', 'One for signing in and one for your cart. No advertising trackers.'],
      ['Your choice', `Write to ${b.email} to see, correct or delete your information. Bills are kept for the time GST law requires.`],
    ],
  },
  refunds: {
    title: 'Cancellations and refunds',
    body: (b) => [
      ['Before we start', 'You can cancel any time before you approve the proof, or before we start making a photo frame, and get all your money back.'],
      ['After we start', 'Once you approve the proof, or we have started your photo frame, the order is being made only for you and cannot be cancelled or returned.'],
      ['If something is wrong', 'If what you receive does not match what you approved, or it arrives damaged, tell us within 7 days with photos. We make it again free or refund you, as you prefer.'],
      ['How refunds are paid', 'Online payments go back to the same card, bank or UPI account within 5 to 7 working days. Cash and UPI payments made to us are returned by UPI or bank transfer.'],
      ['Contact', `${b.email}, ${b.phone}`],
    ],
  },
  shipping: {
    title: 'Delivery and pickup',
    body: (b) => [
      ['Pickup', `Collect free from our studio at ${b.address}, ${b.city} ${b.pincode}. We message you when the order is ready.`],
      ['Courier', 'We send across India by courier. The charge is shown at checkout, and is free above the amount shown in your cart.'],
      ['When it leaves', 'Within the working days shown on the product page, after you approve the proof and pay. Delivery then takes about 1 to 3 days in Tamil Nadu and 3 to 7 days elsewhere.'],
      ['Tracking', 'The courier name and tracking number appear on your order page.'],
      ['If a parcel arrives damaged', 'Take a photo before you open it and tell us within 48 hours. We make it again free.'],
    ],
  },
};
