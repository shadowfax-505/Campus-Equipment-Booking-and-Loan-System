// Staff portal: pages lab staff use to run approvals, collections, returns and payment checks.
// App.jsx mounts these routes and Layout.jsx shows the nav entries for the matching role.
import StaffDashboard from '../pages/staff/Dashboard';
import Requests from '../pages/staff/Requests';
import Collections from '../pages/staff/Collections';
import StaffLoans from '../pages/staff/Loans';
import Extensions from '../pages/staff/Extensions';
import PaymentChecks from '../pages/staff/Payments';
import Maintenance from '../pages/staff/Maintenance';

/** Page shown at / for this role, or null to use the generic home page. */
export const home = <StaffDashboard />;

/** Routes only this role can open: [path, element]. */
export const routes = [
  ['staff/requests', <Requests />],
  ['staff/collections', <Collections />],
  ['staff/loans', <StaffLoans />],
  ['staff/extensions', <Extensions />],
  ['staff/payments', <PaymentChecks />],
  ['staff/maintenance', <Maintenance />],
];

/** Sidebar entries: [link, label]. */
export const nav = [
  ['/staff/requests', 'Requests queue'],
  ['/staff/collections', 'Collections'],
  ['/staff/loans', 'Loans & returns'],
  ['/staff/extensions', 'Extensions'],
  ['/staff/payments', 'Payment checks'],
  ['/staff/maintenance', 'Maintenance'],
  ['/browse', 'Equipment'],
];
