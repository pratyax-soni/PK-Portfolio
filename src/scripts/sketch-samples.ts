/**
 * Ready-made sample apps: shown at once for the example buttons (no AI call), and when the AI is busy, blocked or out of
 * its free daily use. The names and numbers are invented examples, and the page says so.
 */
import type { Sketch, SketchItem } from '../lib/sketch';

const items = (rows: [string, string, string, number, string][]): SketchItem[] =>
  rows.map(([icon, name, note, price, tag]) => ({ icon, name, note, price, tag }));
const make = (
  s: Omit<Sketch, 'items' | 'panel' | 'currency'> & {
    rows: [string, string, string, number, string][];
    panel: [title: string, action: string, picks: [number, number][]];
  },
): Sketch => {
  const all = items(s.rows);
  const [title, action, picks] = s.panel;
  return {
    ...s,
    currency: '₹',
    items: all,
    panel: { title, action, rows: picks.map(([i, qty]) => ({ name: all[i].name, qty, price: all[i].price })) },
  };
};

export const SAMPLES: { words: RegExp; sketch: Sketch }[] = [
  {
    words: /sweet|mithai|halwai|bakery|cake|namkeen|मिठाई/i,
    sketch: make({
      name: 'Mithai Counter',
      line: 'Counter bills, festival orders and stock in one place.',
      menu: ['Counter', 'Orders', 'Stock', 'Customers', 'Reports'],
      title: 'Counter',
      rows: [
        ['🟠', 'Motichoor Laddu', '1 kg', 480, '12 kg left'],
        ['🔶', 'Kaju Katli', '500 g', 520, '6 kg left'],
        ['🍥', 'Ghevar', '1 piece', 350, '9 left'],
        ['🥟', 'Mawa Kachori', '1 piece', 40, '64 left'],
        ['🍮', 'Gulab Jamun', '1 kg', 360, '8 kg left'],
        ['🎁', 'Diwali Box', '1 kg box', 899, '22 orders'],
      ],
      panel: ['Bill', 'Take payment', [[0, 2], [1, 1], [3, 4]]],
      helps: ['Bills by weight, with a WhatsApp receipt', 'Festival orders with advance and pickup date', 'A warning before a sweet runs out'],
      hue: 24,
      service: 'business-software',
    }),
  },
  {
    words: /clinic|doctor|dentist|dental|hospital|physio|vet|patient/i,
    sketch: make({
      name: 'Clinic Desk',
      line: 'Appointments, the waiting queue and fees on one screen.',
      menu: ['Today', 'Queue', 'Patients', 'Fees', 'Reports'],
      title: 'Appointments',
      rows: [
        ['🩺', 'New visit', '20 minutes', 500, '10:00 am'],
        ['🔁', 'Follow-up', '10 minutes', 300, '10:20 am'],
        ['🦷', 'Dental check', '30 minutes', 600, '11:00 am'],
        ['💉', 'Injection', '10 minutes', 200, '11:30 am'],
        ['🧪', 'Lab sample', '10 minutes', 450, '12:00 pm'],
        ['📹', 'Video call', '15 minutes', 400, '5:00 pm'],
      ],
      panel: ['Fees', 'Save payment', [[0, 1], [3, 1], [4, 1]]],
      helps: ['Patients book their own time online', 'A reminder on WhatsApp the day before', 'The day’s fees added up by themselves'],
      hue: 188,
      service: 'web-apps',
    }),
  },
  {
    words: /coaching|tuition|school|class|academy|teacher|institute|student/i,
    sketch: make({
      name: 'Class Manager',
      line: 'Batches, attendance and fee reminders without the registers.',
      menu: ['Batches', 'Students', 'Fees', 'Tests', 'Notices'],
      title: 'Batches',
      rows: [
        ['📐', 'Maths, class 10', 'Mon to Fri', 1500, '28 students'],
        ['🔬', 'Science, class 10', 'Mon to Fri', 1500, '26 students'],
        ['📚', 'English speaking', 'Weekend', 1200, '18 students'],
        ['💻', 'Computer basics', '3 months', 2500, '14 students'],
        ['🧮', 'Accounts, 12th', 'Mon to Sat', 1800, '21 students'],
        ['📝', 'Test series', '10 tests', 999, '40 joined'],
      ],
      panel: ['Fee receipt', 'Send receipt', [[0, 1], [1, 1], [5, 1]]],
      helps: ['Fee reminders sent to parents by themselves', 'Attendance taken on the phone in a minute', 'Test marks shared with every student'],
      hue: 252,
      service: 'web-apps',
    }),
  },
  {
    words: /salon|parlou?r|spa|beauty|barber|gym|fitness|yoga/i,
    sketch: make({
      name: 'Salon Book',
      line: 'Bookings, staff and bills for a busy salon.',
      menu: ['Bookings', 'Staff', 'Services', 'Bills', 'Members'],
      title: 'Bookings',
      rows: [
        ['✂️', 'Haircut', '30 minutes', 300, '11:00 am'],
        ['🎨', 'Hair colour', '90 minutes', 1800, '12:00 pm'],
        ['💆', 'Head massage', '20 minutes', 250, '1:30 pm'],
        ['💅', 'Manicure', '40 minutes', 600, '3:00 pm'],
        ['🧖', 'Facial', '60 minutes', 1200, '4:00 pm'],
        ['👰', 'Bridal package', 'Full day', 9500, '2 booked'],
      ],
      panel: ['Bill', 'Take payment', [[0, 1], [2, 1], [4, 1]]],
      helps: ['Customers pick a time on their phone', 'No two bookings for the same chair', 'A message when it is time to come again'],
      hue: 328,
      service: 'mobile-apps',
    }),
  },
  {
    words: /restaurant|cafe|café|dhaba|food|tiffin|hotel|pizza|kitchen|catering/i,
    sketch: make({
      name: 'Table and Kitchen',
      line: 'Orders go from the table to the kitchen, then to the bill.',
      menu: ['Tables', 'Kitchen', 'Menu', 'Bills', 'Reports'],
      title: 'Menu',
      rows: [
        ['🍛', 'Dal Baati', '1 plate', 220, 'Ready'],
        ['🧀', 'Paneer Tikka', '8 pieces', 260, '12 minutes'],
        ['🫓', 'Butter Naan', '1 piece', 45, 'Ready'],
        ['🍚', 'Jeera Rice', '1 bowl', 140, 'Ready'],
        ['🥛', 'Sweet Lassi', '1 glass', 80, 'Ready'],
        ['🍨', 'Kulfi', '1 piece', 70, '18 left'],
      ],
      panel: ['Table 4', 'Print bill', [[0, 2], [2, 4], [4, 2]]],
      helps: ['Orders reach the kitchen without shouting', 'One bill, split any way they like', 'Best and slowest dishes every week'],
      hue: 8,
      service: 'business-software',
    }),
  },
];

/** For any other business. */
export const ANY: Sketch = make({
  name: 'Business Manager',
  line: 'Orders, customers and payments in one place.',
  menu: ['Orders', 'Customers', 'Stock', 'Payments', 'Reports'],
  title: 'Orders',
  rows: [
    ['📦', 'New order', 'Today', 2400, 'To pack'],
    ['🚚', 'Local delivery', 'Today', 1150, 'On the way'],
    ['🧾', 'Monthly customer', 'This week', 5200, 'Unpaid'],
    ['🛠️', 'Service visit', 'Tomorrow', 800, '11:00 am'],
    ['🛒', 'Online order', 'Today', 1799, 'Paid'],
    ['📋', 'Quotation', '3 items', 12500, 'Sent'],
  ],
  panel: ['Order', 'Save order', [[0, 1], [3, 1], [4, 1]]],
  helps: ['Every order in one list, not five chats', 'Payment reminders sent by themselves', 'Today’s sales on your phone'],
  hue: 228,
  service: 'business-software',
});

export const sampleFor = (text: string): Sketch => SAMPLES.find((s) => s.words.test(text))?.sketch ?? ANY;
