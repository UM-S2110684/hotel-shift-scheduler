import React, { useState, useMemo, useEffect } from 'react';
import { Calendar, Users, Settings, Download, Upload, Plus, Trash2 } from 'lucide-react';
import { generateSchedule, DaySchedule, Staff, StaffType } from './scheduler';

export default function App() {
  const [activeTab, setActiveTab] = useState('staff');
  
  // State for config
  const [allStaff, setAllStaff] = useState<Staff[]>([]);
  const [schedule, setSchedule] = useState<DaySchedule[]>([]);
  const [prevDays, setPrevDays] = useState<Record<string, number>>({});
  const [offReqs, setOffReqs] = useState<Record<string, number[]>>({});

  // Form State
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<StaffType>('Cashier');
  const [newAllowed, setNewAllowed] = useState('');

  // Load from LocalStorage
  useEffect(() => {
    const saved = localStorage.getItem('staffConfig');
    if (saved) {
      try {
        setAllStaff(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse saved staff config");
      }
    }
  }, []);

  // Save to LocalStorage
  useEffect(() => {
    localStorage.setItem('staffConfig', JSON.stringify(allStaff));
  }, [allStaff]);

  const handleGenerate = () => {
    if (allStaff.length === 0) {
      alert("Please add staff first!");
      return;
    }
    const res = generateSchedule(allStaff, prevDays, offReqs);
    setSchedule(res);
    setActiveTab('calendar');
  };

  const handlePrevDayChange = (staffId: string, val: number) => {
    setPrevDays(p => ({ ...p, [staffId]: val }));
  };

  const addOffRequest = (staffId: string, inputStr: string) => {
    const newDays = new Set<number>();
    let processedStr = inputStr;

    const rangeRegex = /(\d+)[^\d-]*-[^\d-]*(\d+)/g;
    let match;
    while ((match = rangeRegex.exec(inputStr)) !== null) {
      const start = parseInt(match[1], 10);
      const end = parseInt(match[2], 10);
      if (start <= end && start >= 1 && end <= 31) {
        for (let i = start; i <= end; i++) newDays.add(i);
      }
      processedStr = processedStr.replace(match[0], '');
    }

    const singleNumRegex = /\b(\d+)\b/g;
    while ((match = singleNumRegex.exec(processedStr)) !== null) {
       const day = parseInt(match[1], 10);
       if (day >= 1 && day <= 31) newDays.add(day);
    }

    setOffReqs(p => {
      const current = new Set(p[staffId] || []);
      newDays.forEach(d => current.add(d));
      return { ...p, [staffId]: Array.from(current).sort((a,b)=>a-b) };
    });
  };

  const removeOffRequest = (staffId: string, day: number) => {
    setOffReqs(p => ({
      ...p,
      [staffId]: (p[staffId] || []).filter(d => d !== day)
    }));
  };

  // Staff CRUD
  const handleAddStaff = () => {
    if (!newName.trim()) return;
    const newS: Staff = {
      id: Date.now().toString(),
      name: newName.trim(),
      type: newType,
      allowedShifts: newAllowed.trim() ? newAllowed.split(',').map(s => s.trim()) : undefined
    };
    setAllStaff([...allStaff, newS]);
    setNewName('');
    setNewAllowed('');
  };

  const handleDeleteStaff = (id: string) => {
    setAllStaff(allStaff.filter(s => s.id !== id));
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const json = JSON.parse(evt.target?.result as string);
        setAllStaff(json);
        alert("Imported successfully!");
      } catch (err) {
        alert("Invalid JSON file.");
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // reset
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(allStaff, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'staff_config.json');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const cStaff = allStaff.filter(s => s.type === 'Cashier');
  const sStaff = allStaff.filter(s => s.type === 'Service');

  // Summarize stats
  const stats = useMemo(() => {
    if (!schedule.length) return {};
    const st: Record<string, { shifts: number, maxStreak: number }> = {};
    allStaff.forEach(s => st[s.id] = { shifts: 0, maxStreak: 0 });
    
    const streak: Record<string, number> = {...prevDays};
    allStaff.forEach(s => { if(streak[s.id]===undefined) streak[s.id]=0; });

    schedule.forEach(day => {
       const todayWorkers = new Set<string>();
       day.assignments.forEach(a => {
         st[a.staffId].shifts += 1;
         todayWorkers.add(a.staffId);
       });
       allStaff.forEach(s => {
         if (todayWorkers.has(s.id)) {
           streak[s.id] += 1;
           if (streak[s.id] > st[s.id].maxStreak) st[s.id].maxStreak = streak[s.id];
         } else {
           streak[s.id] = 0;
         }
       });
    });
    return st;
  }, [schedule, prevDays, allStaff]);

  const exportToCSV = () => {
    if (!schedule.length) {
      alert("Please generate the schedule first.");
      return;
    }
    
    let csv = 'May-26,,' + Array.from({length: 31}, (_, i) => i + 1).join(',') + '\n';
    const days = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];
    csv += ',,' + Array.from({length: 31}, (_, i) => days[i % 7]).join(',') + '\n';
    
    const getStaffRow = (staff: Staff, defaultCode: string) => {
      let row = `"${staff.name}","${defaultCode}"`;
      for (let d = 1; d <= 31; d++) {
        const dayData = schedule.find(s => s.day === d);
        const assignment = dayData?.assignments.find(a => a.staffId === staff.id);
        row += `,${assignment ? assignment.shiftId : 'OD'}`;
      }
      return row + '\n';
    };

    csv += 'CASHIERS / HOSTESS\n';
    cStaff.forEach(staff => csv += getStaffRow(staff, ''));

    csv += 'F&B SERVICES\n';
    sStaff.forEach(staff => csv += getStaffRow(staff, ''));

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'May_2026_Shift_Schedule.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div>
      <header style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <div>
          <h1>Shift Scheduler</h1>
          <div className="subtitle">May 2026 - Guest Service Team</div>
        </div>
        {schedule.length > 0 && (
          <button style={{display: 'flex', alignItems: 'center', gap: '8px'}} onClick={exportToCSV}>
             <Download size={18} /> Export CSV
          </button>
        )}
      </header>

      <div className="tabs">
        <div 
          className={`tab ${activeTab === 'staff' ? 'active' : ''}`}
          onClick={() => setActiveTab('staff')}
        >
          <Users size={18} style={{display: 'inline', marginRight: 8, verticalAlign: 'middle'}}/>
          Staff Management
        </div>
        <div 
          className={`tab ${activeTab === 'generate' ? 'active' : ''}`}
          onClick={() => setActiveTab('generate')}
        >
          <Settings size={18} style={{display: 'inline', marginRight: 8, verticalAlign: 'middle'}}/>
          Engine Configuration
        </div>
        <div 
          className={`tab ${activeTab === 'calendar' ? 'active' : ''}`}
          onClick={() => setActiveTab('calendar')}
        >
          <Calendar size={18} style={{display: 'inline', marginRight: 8, verticalAlign: 'middle'}}/>
          Month View
        </div>
        <div 
          className={`tab ${activeTab === 'stats' ? 'active' : ''}`}
          onClick={() => setActiveTab('stats')}
        >
          Roster Analytics
        </div>
      </div>

      {activeTab === 'staff' && (
        <div className="glass-panel">
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <h2>Team Database</h2>
            <div style={{display: 'flex', gap: '1rem'}}>
               <button onClick={handleExportJSON} style={{background: 'transparent', border: '1px solid var(--border)', padding: '0.5rem 1rem'}}>
                 <Download size={16} style={{display:'inline', marginRight: 8}}/> Export JSON
               </button>
               <label style={{background: 'rgba(59, 130, 246, 0.2)', border: '1px solid #3b82f6', padding: '0.5rem 1rem', borderRadius: '8px', cursor: 'pointer', color: '#60a5fa'}}>
                 <Upload size={16} style={{display:'inline', marginRight: 8}}/> Import JSON
                 <input type="file" accept=".json" style={{display: 'none'}} onChange={handleImportJSON} />
               </label>
            </div>
          </div>
          
          <div style={{display: 'flex', gap: '2rem', marginTop: '2rem'}}>
             <div style={{flex: 2}}>
                <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem'}}>
                  <div>
                    <h3 style={{color: '#60a5fa', marginBottom: '1rem'}}>Cashier Team ({cStaff.length})</h3>
                    <ul style={{listStyle: 'none'}}>
                      {cStaff.map(s => (
                        <li key={s.id} style={{display: 'flex', justifyContent: 'space-between', padding: '0.5rem', borderBottom: '1px solid var(--border)', background: 'rgba(0,0,0,0.2)', marginBottom: '4px', borderRadius: '4px'}}>
                           <div>
                             <div>{s.name}</div>
                             {s.allowedShifts && <small style={{color: '#fca5a5'}}>Restricted: {s.allowedShifts.join(', ')}</small>}
                           </div>
                           <Trash2 size={16} color="#ef4444" style={{cursor: 'pointer'}} onClick={() => handleDeleteStaff(s.id)}/>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 style={{color: '#a78bfa', marginBottom: '1rem'}}>F&B Services ({sStaff.length})</h3>
                    <ul style={{listStyle: 'none'}}>
                      {sStaff.map(s => (
                        <li key={s.id} style={{display: 'flex', justifyContent: 'space-between', padding: '0.5rem', borderBottom: '1px solid var(--border)', background: 'rgba(0,0,0,0.2)', marginBottom: '4px', borderRadius: '4px'}}>
                           <div>
                             <div>{s.name}</div>
                             {s.allowedShifts && <small style={{color: '#fca5a5'}}>Restricted: {s.allowedShifts.join(', ')}</small>}
                           </div>
                           <Trash2 size={16} color="#ef4444" style={{cursor: 'pointer'}} onClick={() => handleDeleteStaff(s.id)}/>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
             </div>

             <div style={{flex: 1, background: 'rgba(255,255,255,0.05)', padding: '1rem', borderRadius: '8px'}}>
                <h3 style={{marginBottom: '1rem'}}>Add New Staff</h3>
                <input 
                  type="text" placeholder="Full Name" value={newName} onChange={e=>setNewName(e.target.value)}
                  style={{width: '100%', padding: '0.75rem', marginBottom: '1rem', background: 'rgba(0,0,0,0.5)', border: '1px solid var(--border)', color: 'white', borderRadius: '4px'}}
                />
                <select 
                  value={newType} onChange={e=>setNewType(e.target.value as StaffType)}
                  style={{width: '100%', padding: '0.75rem', marginBottom: '1rem', background: 'rgba(0,0,0,0.5)', border: '1px solid var(--border)', color: 'white', borderRadius: '4px'}}
                >
                  <option value="Cashier">Cashier Team</option>
                  <option value="Service">F&B Service Team</option>
                </select>
                <input 
                  type="text" placeholder="Allowed Shifts (e.g. M06, M07) - Optional" value={newAllowed} onChange={e=>setNewAllowed(e.target.value)}
                  style={{width: '100%', padding: '0.75rem', marginBottom: '1rem', background: 'rgba(0,0,0,0.5)', border: '1px solid var(--border)', color: 'white', borderRadius: '4px'}}
                />
                <button onClick={handleAddStaff} style={{width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px'}}>
                  <Plus size={16}/> Add Staff Member
                </button>
             </div>
          </div>
        </div>
      )}

      {activeTab === 'generate' && (
        <div className="glass-panel">
          <h2>Solver Parameters & Setup</h2>
          <p className="subtitle" style={{marginBottom: '2rem'}}>Define late-April continuity and preferred off-days before generating May 2026.</p>
          
          <div className="grid">
             <div style={{background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '8px'}}>
                <h3 style={{marginBottom: '1rem', color: '#60a5fa'}}>Cashier Shift Continuity</h3>
                {cStaff.map(s => (
                  <div key={s.id} style={{display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', alignItems: 'center'}}>
                    <span style={{fontSize: '0.9rem'}}>{s.name}</span>
                    <input 
                       type="number" min="0" max="6" placeholder="Days"
                       value={prevDays[s.id] || ''} onChange={e => handlePrevDayChange(s.id, parseInt(e.target.value) || 0)}
                       style={{width: '60px', padding: '4px', background: 'transparent', border: '1px solid var(--border)', color: 'white', borderRadius: '4px'}}
                    />
                  </div>
                ))}
             </div>
             <div style={{background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '8px'}}>
                <h3 style={{marginBottom: '1rem', color: '#a78bfa'}}>Service Shift Continuity</h3>
                {sStaff.map(s => (
                  <div key={s.id} style={{display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', alignItems: 'center'}}>
                    <span style={{fontSize: '0.9rem'}}>{s.name}</span>
                    <input 
                       type="number" min="0" max="6" placeholder="Days"
                       value={prevDays[s.id] || ''} onChange={e => handlePrevDayChange(s.id, parseInt(e.target.value) || 0)}
                       style={{width: '60px', padding: '4px', background: 'transparent', border: '1px solid var(--border)', color: 'white', borderRadius: '4px'}}
                    />
                  </div>
                ))}
             </div>

             <div style={{background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '8px', gridColumn: '1 / -1'}}>
                <h3 style={{marginBottom: '1rem'}}>Manage Days Off Requests (May 1-31)</h3>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem'}}>
                  {allStaff.map(s => (
                    <div key={s.id} style={{border: '1px solid var(--border)', padding: '0.5rem', borderRadius: '4px'}}>
                      <div style={{fontSize: '0.9rem', marginBottom: '8px'}}>{s.name}</div>
                      <div style={{display: 'flex', gap: '4px', flexWrap: 'wrap', marginBottom: '8px'}}>
                         {(offReqs[s.id] || []).map(d => (
                           <span key={d} style={{background: 'rgba(239, 68, 68, 0.2)', color: '#fca5a5', padding: '2px 6px', borderRadius: '12px', fontSize: '0.75rem'}}>
                             Day {d} <button onClick={()=>removeOffRequest(s.id, d)} style={{background:'transparent', padding:0, color:'white', marginLeft:'4px'}}>&times;</button>
                           </span>
                         ))}
                      </div>
                      <input 
                        type="text" placeholder="e.g. 1-3, 10, 26-30" 
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            addOffRequest(s.id, (e.target as HTMLInputElement).value);
                            (e.target as HTMLInputElement).value = '';
                          }
                        }}
                        style={{width: '100%', padding: '4px', background: 'transparent', border: '1px solid var(--border)', color: 'white', borderRadius: '4px'}}
                      />
                    </div>
                  ))}
                </div>
             </div>
          </div>

          <div style={{marginTop: '2rem', textAlign: 'center'}}>
             <button onClick={handleGenerate} style={{fontSize: '1.2rem', padding: '1rem 3rem'}}>
               Generate Optimized Schedule
             </button>
          </div>
        </div>
      )}

      {activeTab === 'calendar' && (
        <div className="glass-panel">
          <h2>May 2026 Schedule</h2>
          {!schedule.length ? (
            <div style={{color: 'var(--text-muted)', padding: '2rem', textAlign: 'center'}}>
               No schedule generated yet. Please run the Generator Engine first.
            </div>
          ) : (
            <div className="calendar-grid">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
                <div key={d} className="day-cell header" style={{color: (d==='Sat'||d==='Sun')?'#fca5a5':'var(--text-muted)'}}>{d}</div>
              ))}
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={`empty-${i}`} className="day-cell" style={{opacity: 0.1, background: 'transparent'}}></div>
              ))}
              {schedule.map((dayData) => {
                const cAssignStaff = dayData.assignments.filter(a => allStaff.find(s=>s.id === a.staffId)?.type === 'Cashier');
                const sAssignStaff = dayData.assignments.filter(a => allStaff.find(s=>s.id === a.staffId)?.type === 'Service');

                return (
                  <div key={dayData.day} className="day-cell" style={{border: dayData.isWeekend ? '1px solid rgba(252, 165, 165, 0.2)' : ''}}>
                    <div className="day-number" style={{color: dayData.isWeekend ? '#fca5a5' : ''}}>{dayData.day}</div>
                    
                    <div style={{marginBottom: '8px'}}>
                      {cAssignStaff.map(a => {
                        const staff = allStaff.find(s=>s.id===a.staffId);
                        return (
                          <div key={a.staffId} className="shift-chip" title={staff?.name}>
                            <b style={{marginRight: '8px'}}>{a.shiftId}</b> 
                            <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                              {staff?.name?.split(' ')[0]}
                            </span>
                          </div>
                      )})}
                    </div>
                    <div>
                      {sAssignStaff.map(a => {
                        const staff = allStaff.find(s=>s.id===a.staffId);
                        return (
                          <div key={a.staffId} className="shift-chip service" title={staff?.name}>
                            <b style={{marginRight: '8px'}}>{a.shiftId}</b> 
                            <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                              {staff?.name?.split(' ')[0]}
                            </span>
                          </div>
                      )})}
                    </div>
                    
                    {(() => {
                        const workingStaffIds = new Set(dayData.assignments.map(a => a.staffId));
                        const offStaff = allStaff.filter(s => !workingStaffIds.has(s.id));
                        const preferredOff = offStaff.filter(s => (offReqs[s.id] || []).includes(dayData.day));
                        const normalOff = offStaff.filter(s => !(offReqs[s.id] || []).includes(dayData.day));

                        if (preferredOff.length === 0 && normalOff.length === 0) return null;

                        return (
                          <div style={{marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.1)', fontSize: '0.65rem', lineHeight: '1.2'}}>
                            {preferredOff.length > 0 && (
                               <div style={{color: '#fca5a5', marginBottom: '2px'}} title={preferredOff.map(s => s.name).join(', ')}>
                                 <b>Req Off:</b> {preferredOff.map(s => s.name.split(' ')[0]).join(', ')}
                               </div>
                            )}
                            {normalOff.length > 0 && (
                               <div style={{color: '#94a3b8'}} title={normalOff.map(s => s.name).join(', ')}>
                                 <b>Normal Off:</b> {normalOff.map(s => s.name.split(' ')[0]).join(', ')}
                               </div>
                            )}
                          </div>
                        );
                    })()}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'stats' && (
        <div className="glass-panel">
          <h2>Roster Analytics</h2>
          {!schedule.length ? (
            <div style={{color: 'var(--text-muted)'}}>Run generator to see stats.</div>
          ) : (
            <div style={{display: 'flex', gap: '2rem', marginTop: '1rem'}}>
               <div style={{flex: 1}}>
                  <h3 style={{color: '#60a5fa'}}>Cashier Statistics</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Name</th><th>Shifts</th><th>Off Days</th><th>Max Streak</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cStaff.map(s => (
                        <tr key={s.id}>
                          <td>{s.name}</td>
                          <td>{stats[s.id]?.shifts || 0}</td>
                          <td>{31 - (stats[s.id]?.shifts || 0)}</td>
                          <td>{stats[s.id]?.maxStreak || 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
               </div>
               <div style={{flex: 1}}>
                  <h3 style={{color: '#a78bfa'}}>Service Statistics</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Name</th><th>Shifts</th><th>Off Days</th><th>Max Streak</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sStaff.map(s => (
                        <tr key={s.id}>
                          <td>{s.name}</td>
                          <td>{stats[s.id]?.shifts || 0}</td>
                          <td>{31 - (stats[s.id]?.shifts || 0)}</td>
                          <td>{stats[s.id]?.maxStreak || 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
               </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
