import { leafColour } from '../data/leafColours';

export function MemberLeaf({ name, color, angle = 0, showInitial = true, className = '' }) {
  const tone = leafColour(color);
  const [initial = ''] = Array.from(name?.trim() || '');

  return (
    <span className={`member-leaf ${className}`} aria-hidden="true" style={{
      '--member-tone': tone.value,
      '--leaf-angle': `${angle}deg`,
    }}>
      <span className="leaf-silhouette" />
      {showInitial && <span className="leaf-initial">{initial.toUpperCase()}</span>}
    </span>
  );
}

const leafAngles = [-24, 21, -13, 33];

export default function LeafGroup({ members = [], interactive = false, onMemberSelect }) {
  return (
    <ul className="leaf-group" aria-label="Clover members">
      {members.map((member, index) => {
        const leaf = <MemberLeaf name={member.name} color={member.color} angle={leafAngles[index % leafAngles.length]} />;
        return (
          <li className="leaf-member" key={`${member.name}-${index}`}>
            {interactive ? (
              <button className="leaf" type="button" aria-label={`Open ${member.name}'s shared diary`} title={member.name}
                onClick={() => onMemberSelect?.(member)}>
                {leaf}
              </button>
            ) : <>{leaf}<span className="visually-hidden">{member.name}</span></>}
          </li>
        );
      })}
    </ul>
  );
}

const flowerPositions = [
  [50, 19], [29, 34], [71, 34], [39, 51], [61, 51], [20, 20], [80, 20], [50, 42],
];

export function Flowerpot({ circle, onMemberSelect, onOpen }) {
  return <div className="flowerpot" aria-label={`${circle.name} Clover with ${circle.members.length} member${circle.members.length === 1 ? '' : 's'}`}>
    <div className="flowerpot-plant" aria-label="Clover members">
      <span className="flowerpot-stem" aria-hidden="true" />
      {circle.members.map((member, index) => {
        const [left, top] = flowerPositions[index % flowerPositions.length];
        const tone = leafColour(member.color);
        const [initial = ''] = Array.from(member.name?.trim() || '');
        return <button className="flowerpot-leaf" key={member.id || `${member.name}-${index}`} type="button" title={member.name} aria-label={`Open ${member.name}'s shared diary`} style={{ left: `${left}%`, top: `${top}%`, '--member-tone': tone.value }} onClick={() => onMemberSelect?.(member)}><span className="flowerpot-leaf-shape" aria-hidden="true" /><span className="flowerpot-leaf-initial" aria-hidden="true">{initial.toUpperCase()}</span></button>;
      })}
    </div>
    <div className="flowerpot-vessel"><span className="flowerpot-rim" aria-hidden="true" /><strong>{circle.name}</strong><button className="flowerpot-open" type="button" onClick={() => onOpen?.(circle)}>Open shared diary</button></div>
  </div>;
}
