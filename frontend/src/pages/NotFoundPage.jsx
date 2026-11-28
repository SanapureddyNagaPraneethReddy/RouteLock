import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';

export function NotFoundPage() {
  return (
    <div className="container" style={{ paddingTop: 64, paddingBottom: 80 }}>
      <EmptyState
        icon={Compass}
        title="Page Not Found"
        description="The route you requested does not exist or has been moved."
        action={
          <Link to="/" className="btn btn-gold btn-sm">
            Return Home
          </Link>
        }
      />
    </div>
  );
}
