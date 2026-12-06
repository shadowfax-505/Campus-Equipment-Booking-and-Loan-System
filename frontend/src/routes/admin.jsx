// Admin portal: pages administrators use to manage users, inventory, policies and reports.
// App.jsx mounts these routes and Layout.jsx shows the nav entries for the matching role.
import Users from '../pages/admin/Users';
import Inventory from '../pages/admin/Inventory';
import Policies from '../pages/admin/Policies';
import AllFines from '../pages/admin/Fines';
import AdminDisputes from '../pages/admin/Disputes';
import Reports from '../pages/admin/Reports';
import Audit from '../pages/admin/Audit';

/** Page shown at / for this role, or null to use the generic home page. */
export const home = null;

/** Routes only this role can open: [path, element]. */
export const routes = [
  ['admin/users', <Users />],
  ['admin/inventory', <Inventory />],
  ['admin/policies', <Policies />],
  ['admin/fines', <AllFines />],
  ['admin/disputes', <AdminDisputes />],
  ['admin/reports', <Reports />],
  ['admin/audit', <Audit />],
];

/** Sidebar entries: [link, label]. */
export const nav = [
  ['/admin/users', 'Users'],
  ['/admin/inventory', 'Inventory'],
  ['/admin/policies', 'Policies & scoring'],
  ['/admin/fines', 'All fines'],
  ['/admin/disputes', 'Disputes'],
  ['/admin/reports', 'Reports'],
  ['/admin/audit', 'Audit log'],
];
