"use client";
import PrioritySelect from "../PrioritySelect";

const selStyle: React.CSSProperties = { height: 36, borderRadius: 9, border: "1px solid #D8DFEA", fontFamily: "inherit", fontSize: 14, padding: "0 8px", background: "#fff" };

export default function CompareControls({ gameId, initialPriority }: { gameId: number; initialPriority: string; initialApproved?: boolean }) {
  return (
    <>
      <td>
        <PrioritySelect gameId={gameId} initial={initialPriority} style={selStyle} />
      </td>
      <td>
        <span className="badge green">Tự động · Đang hiện</span>
      </td>
    </>
  );
}
