import { formatMovieCount } from '../../../utils/format.ts';
import './SectionHeader.css';

type SectionHeaderProps = {
  id: string;
  heading: string;
  subtitle: string;
  count?: number;
  headingClassName?: string;
};

export default function SectionHeader({
  id,
  heading,
  subtitle,
  count,
  headingClassName = '',
}: SectionHeaderProps) {
  return (
    <div className="section-heading">
      <div>
        <h2 id={id} className={`section-heading__text ${headingClassName}`}>
          {heading}
        </h2>
        <p className="section-heading__subtitle">{subtitle}</p>
      </div>
      {count !== undefined && (
        <p aria-live="polite" className="count-pill">
          {formatMovieCount(count)}
        </p>
      )}
    </div>
  );
}
