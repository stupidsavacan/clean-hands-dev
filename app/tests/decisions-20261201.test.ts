// 2026-12-01: decisions HD17-HD32 (src/data/hitman-decisions.json), made by Claude on the user's instruction to follow
// HITMAN. Each stays a todo here until a real test holds it; then the ledger row names that test and the line goes.
import {test} from 'node:test';

const todo:[string,string][]=[
 ['HD17','a guard bags a found body and drags it to the stage bodyStorage'],
 ['HD18','dropped things are illegal, suspicious or harmless; civilians fetch a guard, the guard takes it to storage'],
 ['HD19','the club and the test stage name an itemStorage and a bodyStorage'],
 ['HD20','a trespasser is escorted to the exit; following ends it without suspicion'],
 ['HD21','blend-in spots and the acts each disguise may do in public come from stage data'],
 ['HD22','incidents carry a weight and guards take the heavier; told knowledge arrives late and expires'],
 ['HD23','someone comes to look at any broken device'],
 ['HD24','leading by talk only happens in chance scripts'],
 ['HD25','vault, ledge, cover and hiding only at placed points; a hiding place takes two'],
 ['HD26','the shoulder swaps only while aiming'],
 ['HD27','a standard gamepad plays the game'],
 ['HD30','witnesses of one incident make one report'],
 ['HD31','club bodyguards wait at the door and walk in formation'],
 ['HD32','a crowd member picked as reporter becomes a full NPC'],
];
for(const [id,text] of todo)test.todo(`${id}: ${text}`);
// Built in round 2: no longer a todo. The ledger still names this file for them until its tests column is moved to
// the test that holds each row, so the id stays written here (hitman-decisions.test.ts checks it).
// HD29 → tests/incident-priority.test.ts
