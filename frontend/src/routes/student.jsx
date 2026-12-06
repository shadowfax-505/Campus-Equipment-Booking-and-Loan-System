import Bookings from '../pages/student/Bookings';
import Browse from '../pages/student/Browse';
import Credit from '../pages/student/Credit';
import StudentDashboard from '../pages/student/Dashboard';
import Disputes from '../pages/student/Disputes';
import EquipmentDetail from '../pages/student/EquipmentDetail';
import Fines from '../pages/student/Fines';
import Loans from '../pages/student/Loans';

export const home = <StudentDashboard />;

// The catalog is available to every signed-in role.
export const shared = [
  ['browse', <Browse />],
  ['equipment/:id', <EquipmentDetail />],
];

export const routes = [
  ['bookings', <Bookings />],
  ['loans', <Loans />],
  ['fines', <Fines />],
  ['credit', <Credit />],
  ['disputes', <Disputes />],
];

export const nav = [
  ['/browse', 'Browse equipment'],
  ['/bookings', 'My bookings'],
  ['/loans', 'My loans'],
  ['/fines', 'Fines & payments'],
  ['/credit', 'Credit score'],
  ['/disputes', 'Disputes'],
];
