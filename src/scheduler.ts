export type StaffType = 'Cashier' | 'Service';

export interface Staff {
  id: string;
  name: string;
  type: StaffType;
  allowedShifts?: string[]; // If undefined, can work any shift
}

export interface Assignment {
  shiftId: string;
  staffId: string;
}

export interface DaySchedule {
  day: number;
  isWeekend: boolean;
  assignments: Assignment[];
}

// Helpers
const isWeekend = (day: number) => {
  // May 1, 2026 is a Friday.
  // day 1 = Fri (5), day 2 = Sat (6), day 3 = Sun (0)
  const d = (day + 4) % 7;
  return d === 6 || d === 0;
};

// Shuffling helper
export const shuffle = <T>(array: T[]) => array.sort(() => Math.random() - 0.5);

export function generateSchedule(allStaff: Staff[], previousDaysActive: Record<string, number> = {}, offPreferences: Record<string, number[]> = {}): DaySchedule[] {
  const schedule: DaySchedule[] = [];
  
  const cStaff = allStaff.filter(s => s.type === 'Cashier');
  const sStaff = allStaff.filter(s => s.type === 'Service');

  // Track state
  const consecutiveWork = { ...previousDaysActive };
  allStaff.forEach(s => { 
    if (consecutiveWork[s.id] === undefined) consecutiveWork[s.id] = 0; 
  });
  
  const totalWorked = {} as Record<string, number>;
  
  for (let day = 1; day <= 31; day++) {
    const weekend = isWeekend(day);
    const dayAssignments: Assignment[] = [];
    
    // Shifts needed today
    const cShifts = weekend ? ['M06', 'M09', 'R12', 'A14'] : ['M06', 'M10', 'A14'];
    const sShifts = weekend ? ['M05', 'M06', 'M07', 'M09', 'R12', 'R13', 'A14.3'] : ['M05', 'M06', 'M07', 'R12', 'R13', 'A14.3'];
    
    const assignTeam = (team: Staff[], shifts: string[]) => {
      let unassignedShifts = [...shifts];
      let eligibleStaff = team.filter(s => {
          const requestedOff = offPreferences[s.id]?.includes(day);
          return !requestedOff; 
      });
      // Sort staff by priority to get scheduled (fewer consecutive days, fewer total shifts)
      eligibleStaff.sort((a, b) => {
        const strictH = (s: Staff) => s.allowedShifts ? 1 : 0; // High priority if restricted
        if (strictH(a) !== strictH(b)) return strictH(b) - strictH(a);
        
        return (totalWorked[a.id] || 0) - (totalWorked[b.id] || 0);
      });
      
      const todayAssigned = new Set<string>();

      // Greedy assignment
      unassignedShifts.forEach(shift => {
        for (const staff of eligibleStaff) {
          if (todayAssigned.has(staff.id)) continue;
          if (consecutiveWork[staff.id] >= 6) continue; // max 6 consecutive days
          if (staff.allowedShifts && !staff.allowedShifts.includes(shift)) continue;
          
          // Match!
          dayAssignments.push({ shiftId: shift, staffId: staff.id });
          todayAssigned.add(staff.id);
          totalWorked[staff.id] = (totalWorked[staff.id] || 0) + 1;
          break; // move to next shift
        }
      });
      
      // Update consecutive tracker
      team.forEach(s => {
        if (todayAssigned.has(s.id)) {
          consecutiveWork[s.id] += 1;
        } else {
          consecutiveWork[s.id] = 0;
        }
      });
    };

    assignTeam(cStaff, cShifts);
    assignTeam(sStaff, sShifts);

    schedule.push({ day, isWeekend: weekend, assignments: dayAssignments });
  }

  return schedule;
}
