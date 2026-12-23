import { formatCast } from '../../../utils/format.ts';
import './CastList.css';

export default function CastList({ cast }: { cast: string[] | undefined }) {
  const members = formatCast(cast);

  if (members.length === 0) {
    return <p className="cast-list__empty">No cast information available.</p>;
  }

  return (
    <ul aria-label="Cast" className="cast-list">
      {members.map((member) => (
        <li key={member} className="cast-list__item">
          {member}
        </li>
      ))}
    </ul>
  );
}
