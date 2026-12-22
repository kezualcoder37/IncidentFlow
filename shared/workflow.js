export const stages = ['Investigating', 'Identified', 'Monitoring', 'Resolved']
export const levels = ['Critical', 'High', 'Medium', 'Low']
export const transitions = {
  Investigating: ['Identified', 'Monitoring', 'Resolved'],
  Identified: ['Investigating', 'Monitoring', 'Resolved'],
  Monitoring: ['Investigating', 'Identified', 'Resolved'],
  Resolved: ['Investigating'],
}
export const incidentKey = (item) => 'INC-' + item.number
export const active = (item) => !item.archived && item.status !== 'Resolved'
