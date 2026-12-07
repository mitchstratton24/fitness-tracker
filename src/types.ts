// Simplified types for single-user tracker

export interface Profile {
  id: string
  name: string
  age?: number
  gender?: 'male' | 'female' | 'other'
  heightCm?: number
  activityLevel?: 'sedentary' | 'light' | 'moderate' | 'active' | 'very active'
  goal?: 'lose' | 'maintain' | 'gain'
  tdee?: number
  targetCalories?: number
}

export interface DailyEntry {
  id: string
  profileId: string
  date: string // YYYY-MM-DD
  weightKg?: number
  calorieEstimate?: number
  note?: string
}

export interface WeightGoal {
  id: string
  profileId: string
  targetWeightKg: number
  targetDate: string // YYYY-MM-DD
  createdAt: string
}

export interface AppState {
  profiles: Profile[]
  activeProfileId: string
  entries: DailyEntry[]
  weightGoals: WeightGoal[]
}
