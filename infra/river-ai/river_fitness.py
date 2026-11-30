"""RC436 River Fitness: safe plan-profile and package contracts (no medical diagnosis)."""
from dataclasses import dataclass, asdict
TIERS={"bronze","silver","gold","diamond"}
GOALS={"general_fitness","strength","mobility","endurance","weight_management","healthy_habits"}
def normalize_tier(tier):
 t=str(tier or "").lower().strip()
 if t not in TIERS: raise ValueError("unknown tier")
 return t
def profile(age,weight_kg,height_cm,goal,experience="beginner",equipment=None,limitations=None,language="en"):
 if isinstance(age,bool) or not isinstance(age,int) or age<18 or age>120: raise ValueError("adult age required")
 if not isinstance(weight_kg,(int,float)) or weight_kg<=0 or weight_kg>500: raise ValueError("invalid weight")
 if not isinstance(height_cm,(int,float)) or height_cm<=0 or height_cm>300: raise ValueError("invalid height")
 if goal not in GOALS: raise ValueError("unknown goal")
 return {"age":age,"weight_kg":float(weight_kg),"height_cm":float(height_cm),"goal":goal,"experience":experience,"equipment":list(equipment or []),"limitations":str(limitations or ""),"language":language}
def plan_contract(user_profile,tier="bronze",days_per_week=3):
 t=normalize_tier(tier)
 if not isinstance(days_per_week,int) or not 1<=days_per_week<=7: raise ValueError("days per week 1-7")
 return {"profile":user_profile,"tier":t,"schedule":{"days_per_week":days_per_week},"sections":["warmup","exercises","cooldown","progress_tracking","safety_notes"],"nutrition":{"enabled":t in {"silver","gold","diamond"},"mode":"general_educational_guidance","individualized_clinical_diet":False},"coach":{"avatar":"NovaRiver","voice":True,"animated_motion":True,"interactive_q_and_a":True},"safety":{"adult_only":True,"medical_diagnosis":False,"stop_if_pain_or_distress":True,"professional_review_for_conditions":True}}
