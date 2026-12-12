import SubmitButton from './SubmitButton';
import { syncNow } from '@/app/actions/app';

export default function SyncForm({ back, primary }: { back: string; primary?: boolean }) {
  return (
    <form action={syncNow}>
      <input type="hidden" name="back" value={back} />
      <SubmitButton className={primary ? 'btn pri' : 'btn'} pending="Đang đồng bộ…">Đồng bộ ngay</SubmitButton>
    </form>
  );
}
