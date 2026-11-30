"""RC437 NovaRiver virtual coach interface contract."""
MODES={"exercise_demo","spoken_explanation","pose_cues","question_answer","lesson"}
def session(mode,exercise=None,language="en",voice=True,avatar_motion=True):
 if mode not in MODES: raise ValueError("invalid coach mode")
 return {"coach":"NovaRiver","mode":mode,"exercise":exercise,"language":language,"voice_enabled":bool(voice),"avatar_motion_enabled":bool(avatar_motion),"animation_contract":{"motions":["idle","explain","demonstrate","encourage","pause"],"camera":"full_body_when_exercise_demo","rendering":"client_or_stream_adapter"},"exercise_safety":{"demo_is_informational":True,"no_claim_of_real_time_form_correction":True}}
