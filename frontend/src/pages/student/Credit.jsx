import { get } from '../../api';
import { Loader, useLoad } from '../../components/ui';
import CreditDetail from '../../components/CreditDetail';

export default function Credit() {
  const s = useLoad(() => get('/credit'));
  return (
    <Loader state={s}>{(c) => <CreditDetail c={c} />}</Loader>
  );
}
