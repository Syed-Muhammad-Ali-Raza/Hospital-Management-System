import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button } from '../components/ui';

export default function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="panel max-w-md p-10 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Compass className="h-7 w-7" />
        </span>
        <p className="eyebrow mt-5">404 - Off the ward</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">This page isn’t in the chart</h1>
        <p className="mt-2 text-sm text-slate-500">The address may have changed, or you may not have access to this area.</p>
        <Link to="/app" className="mt-6 inline-block"><Button variant="dark">Back to dashboard</Button></Link>
      </div>
    </div>
  );
}
