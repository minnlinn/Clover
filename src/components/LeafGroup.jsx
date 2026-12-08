import { leafColour } from '../data/leafColours';
import cloverPotMembers from '../assets/clover-pot-members.png';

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
  [42, 29, -28], [56, 29, 28], [41, 40, -48], [57, 40, 48],
  [33, 48, -65], [65, 48, 65], [25, 54, -78], [73, 54, 78],
];

export function Flowerpot({ circle, onMemberSelect, onOpen }) {
  return <div className="flowerpot" aria-label={`${circle.name} Clover with ${circle.members.length} member${circle.members.length === 1 ? '' : 's'}`}>
    <div className="flowerpot-plant" aria-label="Clover members">
      <img className="flowerpot-art" src={cloverPotMembers} alt="" aria-hidden="true" />
      {circle.members.map((member, index) => {
        const [left, top, angle] = flowerPositions[index % flowerPositions.length];
        const tone = leafColour(member.color);
        const [initial = ''] = Array.from(member.name?.trim() || '');
        return <button className="flowerpot-leaf" key={member.id || `${member.name}-${index}`} type="button" title={member.name} aria-label={`Open ${member.name}'s shared diary`} style={{ left: `${left}%`, top: `${top}%`, '--member-tone': tone.value, '--member-text': tone.text, '--leaf-angle': `${angle}deg` }} onClick={() => onMemberSelect?.(member)}><span className="flowerpot-leaf-shape" aria-hidden="true" /><span className="flowerpot-leaf-initial" aria-hidden="true">{initial.toUpperCase()}</span></button>;
      })}
      <div className="flowerpot-vessel"><strong>{circle.name}</strong><button className="flowerpot-open" type="button" onClick={() => onOpen?.(circle)}>Open shared diary</button></div>
    </div>
  </div>;
}
