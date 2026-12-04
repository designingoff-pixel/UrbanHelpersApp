import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
  Modal,
  Alert,
  Vibration,
  Dimensions,
  Platform,
  StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, {
  Path,
  Rect,
  Circle,
  Defs,
  LinearGradient as SvgGradient,
  Stop,
  G,
  Line,
  Text as SvgText,
} from "react-native-svg";
import {
  OpenGymExercise,
  OpenGymSession,
  OpenGymRoutine,
  OpenGymBodyweightEntry,
  OPENGYM_EXERCISES,
  OPENGYM_EXERCISE_MAP,
  OPENGYM_ROUTINES,
  OPENGYM_WEEKLY_SCHEDULE,
} from "@/services/openGymData";
import {
  getActiveSession,
  startOpenGymSession,
  addExerciseToActiveSession,
  updateActiveSet,
  addSetToExercise,
  removeSetFromExercise,
  removeExerciseFromSession,
  cancelActiveSession,
  finishActiveSession,
  getCompletedSessions,
  calculateMuscleRecovery,
  MuscleRecoveryItem,
  getBodyweightHistory,
  logBodyweight,
  getAllRoutines,
  saveCustomRoutine,
  getOpenGymStarterPlanLoaded,
  saveOpenGymStarterPlanLoaded,
  getOpenGymSchedule,
  saveOpenGymSchedule,
} from "@/services/openGymService";

const { width: SW } = Dimensions.get("window");

export function getRoutineExerciseCount(rt?: OpenGymRoutine | null): number {
  if (!rt) return 0;
  if (Array.isArray(rt.exercises)) return rt.exercises.length;
  if (Array.isArray(rt.exerciseIds)) return rt.exerciseIds.length;
  return 0;
}

export function getRoutineExercisesList(rt?: OpenGymRoutine | null): OpenGymExercise[] {
  if (!rt) return [];
  if (Array.isArray(rt.exercises) && rt.exercises.length > 0) return rt.exercises;
  if (Array.isArray(rt.exerciseIds)) {
    return rt.exerciseIds
      .map((id) => OPENGYM_EXERCISE_MAP[id])
      .filter((ex): ex is OpenGymExercise => Boolean(ex));
  }
  return [];
}

export type OpenGymTab = "home" | "plan" | "workout" | "stats" | "exercise";
export type OpenGymSubView = "none" | "muscles" | "history" | "measurements" | "settings" | "routine-detail";

interface Props {
  navigation?: any;
}

export default function OpenGymView({ navigation }: Props) {
  // Navigation tabs & subviews
  const [activeTab, setActiveTab] = useState<OpenGymTab>("home");
  const [subView, setSubView] = useState<OpenGymSubView>("none");

  // Active workout state
  const [activeSession, setActiveSession] = useState<OpenGymSession | null>(null);
  const [sessionDurationSec, setSessionDurationSec] = useState(0);
  const [workoutTitleEdit, setWorkoutTitleEdit] = useState("");

  // Rest Timer state
  const [restTimerSeconds, setRestTimerSeconds] = useState<number | null>(null);
  const [restTimerTotal, setRestTimerTotal] = useState(90);
  const [restTimerPaused, setRestTimerPaused] = useState(false);

  // Home Screen Week Strip state
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayIndex, setSelectedDayIndex] = useState(
    new Date().getDay() === 0 ? 6 : new Date().getDay() - 1
  );

  // Exercise Library state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBodyPart, setSelectedBodyPart] = useState<string>("all");
  const [selectedType, setSelectedType] = useState<string>("any");
  const [selectedEquipment, setSelectedEquipment] = useState<string>("any");
  const [detailExercise, setDetailExercise] = useState<OpenGymExercise | null>(null);
  const [addExerciseModalVisible, setAddExerciseModalVisible] = useState(false);

  // Routine Planner state
  const [planSegment, setPlanSegment] = useState<"schedule" | "routines">("schedule");
  const [howYouTrainMode, setHowYouTrainMode] = useState<"week" | "rotation">("week");
  const [allRoutinesList, setAllRoutinesList] = useState<OpenGymRoutine[]>([]);
  const [selectedRoutineDetail, setSelectedRoutineDetail] = useState<OpenGymRoutine | null>(null);
  const [createRoutineModalVisible, setCreateRoutineModalVisible] = useState(false);
  const [exerciseModalSearch, setExerciseModalSearch] = useState("");
  const [customRoutineName, setCustomRoutineName] = useState("");
const ROUTINE_ICON_OPTIONS = [
  "barbell-outline",
  "fitness-outline",
  "flame-outline",
  "flash-outline",
  "walk-outline",
  "leaf-outline",
  "trophy-outline",
  "heart-outline",
] as const;

function resolveRoutineIcon(val?: string): keyof typeof Ionicons.glyphMap {
  if (!val) return "barbell-outline";
  const map: Record<string, keyof typeof Ionicons.glyphMap> = {
    "🏋️": "barbell-outline",
    "💪": "fitness-outline",
    "🔥": "flame-outline",
    "⚡": "flash-outline",
    "🥊": "fitness-outline",
    "🏃": "walk-outline",
    "🧘": "leaf-outline",
    "🏆": "trophy-outline",
  };
  if (map[val]) return map[val];
  if (/^[a-z0-9-]+$/.test(val)) return val as keyof typeof Ionicons.glyphMap;
  return "barbell-outline";
}

  const [customRoutineEmoji, setCustomRoutineEmoji] = useState("barbell-outline");
  const [exerciseToPlan, setExerciseToPlan] = useState<OpenGymExercise | null>(null);
  const [newRoutineName, setNewRoutineName] = useState("");
  const [starterPlanLoaded, setStarterPlanLoaded] = useState(false);

  // Weekly Schedule: Day index 0 = Monday ... 6 = Sunday
  const [weeklySchedule, setWeeklySchedule] = useState<{ [dayIndex: number]: string | null }>({
    0: null,
    1: null,
    2: null,
    3: null,
    4: null,
    5: null,
    6: null,
  });

  // Stats & Measurements state
  const [statsMetric, setStatsMetric] = useState<"volume" | "time">("volume");
  const [muscleRecovery, setMuscleRecovery] = useState<MuscleRecoveryItem[]>([]);
  const [completedSessions, setCompletedSessions] = useState<OpenGymSession[]>([]);
  const [bodyweightList, setBodyweightList] = useState<OpenGymBodyweightEntry[]>([]);
  const [targetWeight, setTargetWeight] = useState<number | null>(null);
  const [bwRange, setBwRange] = useState<"1M" | "3M" | "1Y" | "All">("3M");
  const [exProgressRange, setExProgressRange] = useState<"1M" | "3M" | "1Y" | "All">("3M");

  // Modals
  const [weightModalVisible, setWeightModalVisible] = useState(false);
  const [goalModalVisible, setGoalModalVisible] = useState(false);
  const [checkinModalVisible, setCheckinModalVisible] = useState(false);
  const [chooseWorkoutModalVisible, setChooseWorkoutModalVisible] = useState(false);
  const [assignDayModalVisible, setAssignDayModalVisible] = useState<number | null>(null);
  const [newWeightInput, setNewWeightInput] = useState("");
  const [newGoalInput, setNewGoalInput] = useState("");

  // Muscle Map State
  const [selectedMuscleFilter, setSelectedMuscleFilter] = useState<string | null>(null);

  // Finish Workout modal
  const [finishModalVisible, setFinishModalVisible] = useState(false);
  const [workoutNotes, setWorkoutNotes] = useState("");

  // Settings
  const [unit, setUnit] = useState<"kg" | "lbs">("kg");
  const [defaultRestDuration, setDefaultRestDuration] = useState(90);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);

  // Measurements subview state
  const [measurements, setMeasurements] = useState<{
    chest?: string;
    waist?: string;
    hips?: string;
    biceps?: string;
    thighs?: string;
    calves?: string;
    bodyFat?: string;
  }>({});

  // ── Initial Data Loading ──────────────────────────────────────────────
  const loadData = async () => {
    try {
      const isLoaded = await getOpenGymStarterPlanLoaded();
      setStarterPlanLoaded(isLoaded);

      const savedSchedule = await getOpenGymSchedule();
      if (savedSchedule) {
        setWeeklySchedule(savedSchedule);
      }

      const act = await getActiveSession();
      setActiveSession(act);
      if (act) {
        const elapsed = Math.floor((Date.now() - act.startTime) / 1000);
        setSessionDurationSec(elapsed);
        setWorkoutTitleEdit(act.routineName);
      }

      const recovery = await calculateMuscleRecovery();
      setMuscleRecovery(recovery);

      const past = await getCompletedSessions();
      setCompletedSessions(past);

      const bw = await getBodyweightHistory();
      setBodyweightList(bw || []);

      const rList = await getAllRoutines();
      if (isLoaded && rList && rList.length > 0) {
        setAllRoutinesList(rList);
      }
    } catch (e) {
      console.warn("Failed to load OpenGym data:", e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // ── Load Starter Plan Handler ─────────────────────────────────────────
  const handleLoadStarterPlan = async () => {
    try {
      setStarterPlanLoaded(true);
      const routinesWithExercises = OPENGYM_ROUTINES.map((rt) => ({
        ...rt,
        exercises: getRoutineExercisesList(rt),
      }));
      setAllRoutinesList(routinesWithExercises);
      const schedule = {
        0: OPENGYM_ROUTINES[0]?.id || null, // Monday: Push
        1: OPENGYM_ROUTINES[1]?.id || null, // Tuesday: Pull
        2: OPENGYM_ROUTINES[4]?.id || null, // Wednesday: Core & Cardio
        3: OPENGYM_ROUTINES[2]?.id || null, // Thursday: Legs
        4: OPENGYM_ROUTINES[3]?.id || null, // Friday: Upper
        5: null, // Saturday: Rest
        6: null, // Sunday: Rest
      };
      setWeeklySchedule(schedule);

      await saveOpenGymStarterPlanLoaded(true);
      await saveOpenGymSchedule(schedule);

      Alert.alert(
        "Starter Plan Loaded",
        "Your 5-day weekly training routine is now set up! You can customize any day anytime."
      );
    } catch (e) {
      console.warn("Error loading starter plan:", e);
    }
  };

  // ── Live Workout Stopwatch Loop ───────────────────────────────────────
  useEffect(() => {
    let interval: any = null;
    if (activeSession) {
      interval = setInterval(() => {
        setSessionDurationSec((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeSession]);

  // ── Auto Rest Timer Countdown Loop ────────────────────────────────────
  useEffect(() => {
    let interval: any = null;
    if (restTimerSeconds !== null && restTimerSeconds > 0 && !restTimerPaused) {
      interval = setInterval(() => {
        setRestTimerSeconds((prev) => {
          if (prev === null || prev <= 1) {
            if (vibrationEnabled) {
              Vibration.vibrate([0, 300, 150, 300]);
            }
            return null;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [restTimerSeconds, restTimerPaused, vibrationEnabled]);

  const triggerRestTimer = (seconds: number = defaultRestDuration) => {
    setRestTimerTotal(seconds);
    setRestTimerSeconds(seconds);
    setRestTimerPaused(false);
  };

  const formatStopwatch = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const mStr = mins < 10 ? "0" + mins : "" + mins;
    const sStr = secs < 10 ? "0" + secs : "" + secs;
    if (hrs > 0) {
      return hrs + ":" + mStr + ":" + sStr;
    }
    return mStr + ":" + sStr;
  };

  // ── Start / Workout Handlers ──────────────────────────────────────────
  const handleStartWorkout = async (routine?: OpenGymRoutine) => {
    const session = await startOpenGymSession(routine?.id);
    setActiveSession(session);
    setSessionDurationSec(0);
    setWorkoutTitleEdit(session.routineName);
    setActiveTab("workout");
    setSubView("none");
    setChooseWorkoutModalVisible(false);
  };

  const handleToggleSetComplete = async (exerciseIndex: number, setIndex: number) => {
    if (!activeSession) return;
    const currentSet = activeSession.exercises?.[exerciseIndex]?.sets?.[setIndex];
    if (!currentSet) return;
    const newCompleted = !currentSet.completed;

    const updated = await updateActiveSet(exerciseIndex, setIndex, {
      completed: newCompleted,
    });
    setActiveSession(updated);

    if (newCompleted) {
      if (vibrationEnabled) {
        Vibration.vibrate(50);
      }
      triggerRestTimer(defaultRestDuration);
    }
  };

  const handleUpdateSetWeight = async (exerciseIndex: number, setIndex: number, text: string) => {
    const num = parseFloat(text) || 0;
    const updated = await updateActiveSet(exerciseIndex, setIndex, { weightKg: num });
    setActiveSession(updated);
  };

  const handleUpdateSetReps = async (exerciseIndex: number, setIndex: number, text: string) => {
    const num = parseInt(text, 10) || 0;
    const updated = await updateActiveSet(exerciseIndex, setIndex, { reps: num });
    setActiveSession(updated);
  };

  const handleAddSet = async (exerciseIndex: number) => {
    const updated = await addSetToExercise(exerciseIndex);
    setActiveSession(updated);
  };

  const handleRemoveExercise = async (exerciseIndex: number) => {
    Alert.alert("Remove Exercise", "Remove this exercise from current workout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          const updated = await removeExerciseFromSession(exerciseIndex);
          setActiveSession(updated);
        },
      },
    ]);
  };

  const handleCancelWorkout = () => {
    Alert.alert("Cancel Workout", "Are you sure you want to discard this workout? Recorded sets will not be saved.", [
      { text: "Keep Training", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: async () => {
          await cancelActiveSession();
          setActiveSession(null);
          setRestTimerSeconds(null);
          setActiveTab("home");
        },
      },
    ]);
  };

  const handleFinishWorkout = async () => {
    if (!activeSession) return;
    const res = await finishActiveSession(workoutNotes);
    setFinishModalVisible(false);
    setActiveSession(null);
    setRestTimerSeconds(null);
    setWorkoutNotes("");
    if (res?.session) {
      setCompletedSessions((prev) => [res.session, ...prev]);
    }
    setActiveTab("stats");
  };

  const handleSaveWeight = async () => {
    const val = parseFloat(newWeightInput);
    if (!isNaN(val) && val > 20 && val < 400) {
      const entry = await logBodyweight(val);
      setBodyweightList((prev) => [...prev, entry]);
      setWeightModalVisible(false);
      setNewWeightInput("");
    } else {
      Alert.alert("Invalid Weight", "Please enter a realistic weight value.");
    }
  };

  const handleSaveGoal = () => {
    const val = parseFloat(newGoalInput);
    if (!isNaN(val) && val > 20 && val < 400) {
      setTargetWeight(val);
      setGoalModalVisible(false);
      setNewGoalInput("");
    }
  };

  // ── Filtered Exercises Memo ───────────────────────────────────────────
  const filteredExercises = useMemo(() => {
    return OPENGYM_EXERCISES.filter((ex) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQ =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.target.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q);

      const matchBp =
        selectedBodyPart === "all" ||
        ex.bodyPart.toLowerCase() === selectedBodyPart.toLowerCase();

      const matchType =
        selectedType === "any" ||
        ex.category.toLowerCase().includes(selectedType.toLowerCase());

      const matchEq =
        selectedEquipment === "any" ||
        ex.equipment.toLowerCase().includes(selectedEquipment.toLowerCase());

      const matchMuscle =
        !selectedMuscleFilter ||
        ex.target.toLowerCase().includes(selectedMuscleFilter.toLowerCase()) ||
        ex.secondaryMuscles.some((m) =>
          m.toLowerCase().includes(selectedMuscleFilter.toLowerCase())
        );

      return matchQ && matchBp && matchType && matchEq && matchMuscle;
    });
  }, [searchQuery, selectedBodyPart, selectedType, selectedEquipment, selectedMuscleFilter]);

  // ── Days of Shown Week Calculation ────────────────────────────────────
  const weekDays = useMemo(() => {
    const today = new Date();
    const currentDay = today.getDay(); // 0 is Sun, 1 is Mon...
    const mondayOffset = currentDay === 0 ? -6 : 1 - currentDay;

    const monday = new Date(today);
    monday.setDate(today.getDate() + mondayOffset + weekOffset * 7);

    const days = [];
    const DAY_NAMES = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
    const FULL_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);

      const isToday =
        d.getDate() === today.getDate() &&
        d.getMonth() === today.getMonth() &&
        d.getFullYear() === today.getFullYear();

      const iso = d.toISOString().split("T")[0];
      const hasCompleted = completedSessions.some((s) => {
        try {
          if (!s || !s.startTime) return false;
          const sDate = new Date(s.startTime);
          if (isNaN(sDate.getTime())) return false;
          const sIso = sDate.toISOString().split("T")[0];
          return sIso === iso;
        } catch {
          return false;
        }
      });

      const routineId = weeklySchedule[i];

      days.push({
        index: i,
        dayName: DAY_NAMES[i],
        fullDayName: FULL_DAYS[i],
        dayNum: d.getDate(),
        isToday,
        routineId,
        hasPlan: !!routineId,
        hasCompleted,
        iso,
      });
    }
    return days;
  }, [weekOffset, weeklySchedule, completedSessions]);

  // Today's schedule data
  const todayWeekDay = weekDays.find((d) => d.isToday) || weekDays[4];
  const todayRoutineId = todayWeekDay.routineId;
  const todayRoutine = allRoutinesList.find((r) => r.id === todayRoutineId);

  // Latest bodyweight & delta
  const latestWeight =
    bodyweightList.length > 0 ? bodyweightList[bodyweightList.length - 1] : null;
  const prevWeight =
    bodyweightList.length > 1 ? bodyweightList[bodyweightList.length - 2] : null;
  const weightDiff =
    latestWeight && prevWeight
      ? Math.round((latestWeight.weightKg - prevWeight.weightKg) * 10) / 10
      : null;

  // ══════════════════════════════════════════════════════════════════════
  // TAB 1: HOME SCREEN (Exact Pixel-Perfect Match to User Screenshot 1)
  // ══════════════════════════════════════════════════════════════════════
  const renderHomeScreen = () => {
    const todayDate = new Date();
    const formattedDate = todayDate.toLocaleDateString("en-US", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });

    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        {/* Top Header: Back Button + Date + Settings Gear */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <Pressable
              style={s.backBtn}
              onPress={() => {
                if (navigation?.canGoBack()) {
                  navigation.goBack();
                } else {
                  navigation?.navigate("HomeDashboard" as any);
                }
              }}
              hitSlop={12}
            >
              <View style={s.backBtnCircle}>
                <Ionicons name="arrow-back" size={18} color="#ffffff" />
              </View>
              <Text style={s.backBtnLabel}>Home</Text>
            </Pressable>
            <Text style={s.headerSubtitle}>{formattedDate}</Text>
          </View>
          <Pressable style={s.iconBtn} onPress={() => setSubView("settings")}>
            <Ionicons name="settings-outline" size={21} color="#ffffff" />
          </Pressable>
        </View>

        {/* ── CARD 1: WEEK STRIP & TODAY WORKOUT ── */}
        <View style={s.card}>
          <View style={s.weekHeaderRow}>
            <Pressable style={s.weekNavBtn} onPress={() => setWeekOffset((p) => p - 1)}>
              <Ionicons name="chevron-back" size={16} color="rgba(235, 235, 245, 0.6)" />
            </Pressable>
            <Text style={s.weekRangeText}>
              {weekOffset === 0 ? "This week" : "Week " + (weekOffset > 0 ? "+" : "") + weekOffset}
            </Text>
            <Pressable style={s.weekNavBtn} onPress={() => setWeekOffset((p) => p + 1)}>
              <Ionicons name="chevron-forward" size={16} color="rgba(235, 235, 245, 0.6)" />
            </Pressable>
          </View>

          <View style={s.weekRow}>
            {weekDays.map((d) => {
              const isSelected = selectedDayIndex === d.index;
              return (
                <Pressable
                  key={d.index}
                  style={[s.wday, isSelected && s.wdaySelected]}
                  onPress={() => setSelectedDayIndex(d.index)}
                >
                  <Text style={[s.wdayLbl, d.isToday && { color: "#30d158", fontWeight: "600" }]}>{d.dayName}</Text>
                  <View style={[s.wdayNumWrap, d.isToday && s.wdayTodaySolidWrap]}>
                    <Text style={[s.wdayNum, d.isToday && s.wdayTodaySolidNum]}>{d.dayNum}</Text>
                  </View>
                  <View
                    style={[
                      s.wdayDot,
                      d.hasCompleted && s.wdayDotDone,
                      !d.hasCompleted && d.hasPlan && s.wdayDotPlan,
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>

          {/* Today's Rest Day / Routine Inner Card */}
          <View style={s.todayInnerCard}>
            <View style={s.rowBetween}>
              <View style={s.todayLeftRow}>
                <View style={s.todayMoonBox}>
                  <Ionicons name={todayRoutine ? "barbell" : "moon"} size={18} color={todayRoutine ? "#30d158" : "rgba(235,235,245,0.7)"} />
                </View>
                <View style={{ marginLeft: 10 }}>
                  <Text style={s.todayEyebrow}>TODAY</Text>
                  <Text style={s.todayMainTitle}>{todayRoutine ? todayRoutine.name : "Rest Day"}</Text>
                </View>
              </View>
              <Pressable
                style={s.todayPlusBtn}
                onPress={() => {
                  if (todayRoutine) {
                    handleStartWorkout(todayRoutine);
                  } else {
                    setChooseWorkoutModalVisible(true);
                  }
                }}
              >
                <Ionicons name={todayRoutine ? "play" : "add"} size={18} color="#ffffff" />
              </Pressable>
            </View>

            {/* Link: Choose a different workout */}
            <Pressable
              style={s.chooseDiffBtn}
              onPress={() => setChooseWorkoutModalVisible(true)}
            >
              <Ionicons name="swap-horizontal" size={15} color="rgba(235,235,245,0.6)" />
              <Text style={s.chooseDiffText}>Choose a different workout</Text>
            </Pressable>
          </View>
        </View>

        {/* ── CARD 2: AT THE GYM / CHECK IN (Blue QR) ── */}
        <Pressable
          style={s.checkinCard}
          onPress={() => setCheckinModalVisible(true)}
        >
          <View style={s.checkinLeft}>
            <View style={s.checkinIconBox}>
              <Ionicons name="qr-code-outline" size={22} color="#ffffff" />
            </View>
            <View style={{ marginLeft: 12 }}>
              <Text style={s.checkinEyebrow}>At the gym</Text>
              <Text style={s.checkinTitle}>Check in</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(235, 235, 245, 0.4)" />
        </Pressable>

        {/* ── CARD 3: WELCOME! LOAD STARTER PLAN (Empty State) ── */}
        {!starterPlanLoaded && allRoutinesList.length === 0 && (
          <View style={s.card}>
            <View style={s.cardHeadRow}>
              <View style={s.cardHeadLeft}>
                <Ionicons name="calendar-outline" size={20} color="rgba(235, 235, 245, 0.8)" />
                <Text style={s.cardHeadTitle}>Welcome!</Text>
              </View>
            </View>
            <Text style={s.welcomeSubText}>
              Set up your weekly routine to get going, or grab a ready-made starter plan.
            </Text>

            {/* Primary Action Button: Load starter plan */}
            <Pressable
              style={s.loadStarterBtn}
              onPress={handleLoadStarterPlan}
            >
              <Ionicons name="clipboard-outline" size={18} color="#000000" />
              <Text style={s.loadStarterBtnText}>Load starter plan</Text>
            </Pressable>

            {/* Ghost Action Button: Build my own plan */}
            <Pressable
              style={s.buildOwnPlanBtn}
              onPress={() => {
                setActiveTab("plan");
                setPlanSegment("schedule");
              }}
            >
              <Text style={s.buildOwnPlanBtnText}>Build my own plan</Text>
            </Pressable>
          </View>
        )}

        {/* ── CARD 4: BODY WEIGHT CARD ── */}
        <View style={s.card}>
          <View style={s.cardHeadRow}>
            <View style={s.cardHeadLeft}>
              <Ionicons name="scale-outline" size={20} color="#40c8e0" />
              <Text style={s.cardHeadTitle}>Body weight</Text>
            </View>
            <View style={s.cardHeadRightActions}>
              <Pressable style={s.goalTextBtn} onPress={() => setGoalModalVisible(true)}>
                <Ionicons name="radio-button-on" size={13} color="#ffd60a" />
                <Text style={s.goalTextBtnLabel}>{targetWeight ? `${targetWeight} ${unit}` : "Goal"}</Text>
              </Pressable>
              <Pressable style={s.logSmallPillBtn} onPress={() => setWeightModalVisible(true)}>
                <Ionicons name="add" size={14} color="#30d158" />
                <Text style={s.logSmallPillText}>Log</Text>
              </Pressable>
            </View>
          </View>

          {latestWeight ? (
            <View>
              <View style={s.weightRow}>
                <Text style={s.bigWeightNumber}>{latestWeight.weightKg}</Text>
                <Text style={s.weightUnitLabel}>{unit}</Text>
                {weightDiff !== null && (
                  <View style={[s.diffPill, weightDiff < 0 ? s.diffPillGreen : s.diffPillOrange]}>
                    <Text style={s.diffPillText}>
                      {(weightDiff > 0 ? "+" + weightDiff : "" + weightDiff) + " " + unit}
                    </Text>
                  </View>
                )}
              </View>

              {/* Sparkline Curve */}
              <View style={s.chartBox}>
                <Svg width={Math.max(100, (SW || 360) - 64)} height={80} viewBox="0 0 300 80">
                  <Defs>
                    <SvgGradient id="bwGrad" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor="#30d158" stopOpacity="0.3" />
                      <Stop offset="1" stopColor="#30d158" stopOpacity="0.0" />
                    </SvgGradient>
                  </Defs>
                  {(() => {
                    const points = bodyweightList.slice(-10);
                    if (!points || points.length === 0) return null;
                    const weights = points.map((p) => Number(p.weightKg)).filter((w) => !isNaN(w) && isFinite(w));
                    if (weights.length === 0) return null;
                    const minW = Math.min(...weights) - 1;
                    const maxW = Math.max(...weights) + 1;
                    const range = maxW - minW || 1;

                    const coords = points.map((p, i) => {
                      const num = Number(p.weightKg) || 0;
                      const x = points.length === 1 ? 150 : (i / (points.length - 1)) * 280 + 10;
                      const y = 70 - ((num - minW) / range) * 55;
                      return { x: isFinite(x) ? x : 150, y: isFinite(y) ? y : 40 };
                    });
                    if (coords.length === 0) return null;

                    let pathD = "M " + coords[0].x + " " + coords[0].y;
                    for (let i = 1; i < coords.length; i++) {
                      pathD += " L " + coords[i].x + " " + coords[i].y;
                    }
                    const areaD = pathD + " L " + coords[coords.length - 1].x + " 75 L " + coords[0].x + " 75 Z";

                    return (
                      <>
                        <Path d={areaD} fill="url(#bwGrad)" />
                        <Path d={pathD} fill="none" stroke="#30d158" strokeWidth="2.2" />
                        {coords.map((c, idx) => (
                          <Circle key={idx} cx={c.x} cy={c.y} r="3" fill="#30d158" />
                        ))}
                      </>
                    );
                  })()}
                </Svg>
              </View>
            </View>
          ) : (
            <View style={s.emptyBwBox}>
              <Text style={s.emptyBwText}>No weigh-ins yet. Log your weight to start the curve.</Text>
            </View>
          )}

          <View style={s.bwFooterRow}>
            <Pressable style={s.bwGoalBottomBtn} onPress={() => setGoalModalVisible(true)}>
              <Ionicons name="radio-button-on" size={13} color="#ffd60a" />
              <Text style={s.bwGoalBottomText}>{targetWeight ? `Goal ${targetWeight} ${unit}` : "Goal"}</Text>
            </Pressable>
            <Pressable style={s.bwAllLink} onPress={() => setSubView("measurements")}>
              <Text style={s.bwAllLinkText}>All weigh-ins ›</Text>
            </Pressable>
          </View>
        </View>

        {/* ── CARD 5: 0 WEEK STREAK CARD ── */}
        <View style={s.card}>
          <View style={s.rowBetween}>
            <View style={s.streakLeftRow}>
              <Ionicons name="flame" size={24} color="#ff9f0a" />
              <View style={{ marginLeft: 12 }}>
                <Text style={s.streakTitle}>
                  {completedSessions.length > 0 ? "1 week streak" : "0 week streak"}
                </Text>
                <Text style={s.streakSub}>
                  {completedSessions.filter((s) => {
                    const diff = (Date.now() - s.startTime) / (7 * 86400000);
                    return diff <= 1;
                  }).length + " this week · " + completedSessions.length + " workouts total"}
                </Text>
              </View>
            </View>
            <Pressable onPress={() => setSubView("history")}>
              <Ionicons name="calendar-outline" size={20} color="rgba(235, 235, 245, 0.4)" />
            </Pressable>
          </View>
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // TAB 2: PLAN SCREEN (Exact Pixel-Perfect Match to User Screenshot 2)
  // ══════════════════════════════════════════════════════════════════════
  const renderPlanScreen = () => {
    const DAY_SHORT = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
    const currentDayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;

    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        {/* Header: Plan + Your weekly routine + Share Icon */}
        <View style={s.header}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable
              style={s.backBtnSmall}
              onPress={() => {
                if (navigation?.canGoBack()) {
                  navigation.goBack();
                } else {
                  navigation?.navigate("HomeDashboard" as any);
                }
              }}
              hitSlop={12}
            >
              <Ionicons name="arrow-back" size={20} color="#ffffff" />
            </Pressable>
            <View>
              <Text style={s.headerTitle}>Plan</Text>
              <Text style={s.headerSubtitle}>
                {howYouTrainMode === "rotation" ? "Your routines in a loop" : "Your weekly routine"}
              </Text>
            </View>
          </View>
          <Pressable
            style={s.iconBtn}
            onPress={() => Alert.alert("Share Plan", "Export routines to share with workout partners.")}
          >
            <Ionicons name="share-outline" size={20} color="#ffffff" />
          </Pressable>
        </View>

        {/* Segmented Switcher: Schedule | Routines */}
        <View style={s.segmentRow}>
          <Pressable
            style={[s.segmentBtn, planSegment === "schedule" && s.segmentBtnActive]}
            onPress={() => setPlanSegment("schedule")}
          >
            <Text style={[s.segmentBtnText, planSegment === "schedule" && s.segmentBtnTextActive]}>
              Schedule
            </Text>
          </Pressable>
          <Pressable
            style={[s.segmentBtn, planSegment === "routines" && s.segmentBtnActive]}
            onPress={() => setPlanSegment("routines")}
          >
            <Text style={[s.segmentBtnText, planSegment === "routines" && s.segmentBtnTextActive]}>
              Routines
            </Text>
          </Pressable>
        </View>

        {/* Schedule Sub-View */}
        {planSegment === "schedule" && (
          <View style={{ marginTop: 14 }}>
            {/* "How you train" Section */}
            <View style={s.card}>
              <View style={s.rowBetween}>
                <View style={s.howTrainLeft}>
                  <View style={s.howTrainIconBox}>
                    <Ionicons name="repeat" size={17} color="#ff9f0a" />
                  </View>
                  <Text style={s.howTrainTitle}>How you train</Text>
                </View>

                {/* Fixed Week | Rotation Switch */}
                <View style={s.howTrainToggle}>
                  <Pressable
                    style={[s.howTrainToggleBtn, howYouTrainMode === "week" && s.howTrainToggleBtnActive]}
                    onPress={() => setHowYouTrainMode("week")}
                  >
                    <Text style={[s.howTrainToggleText, howYouTrainMode === "week" && s.howTrainToggleTextActive]}>
                      Fixed Week
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[s.howTrainToggleBtn, howYouTrainMode === "rotation" && s.howTrainToggleBtnActive]}
                    onPress={() => setHowYouTrainMode("rotation")}
                  >
                    <Text style={[s.howTrainToggleText, howYouTrainMode === "rotation" && s.howTrainToggleTextActive]}>
                      Rotation
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
            <Text style={s.sectionFooterNote}>
              {howYouTrainMode === "rotation"
                ? "Routines in a loop. Whatever is next stays next until you train it."
                : "The same routines on the same weekdays, every week."}
            </Text>

            {/* Empty Routine Notice if none loaded yet */}
            {!starterPlanLoaded && allRoutinesList.length === 0 && (
              <View style={s.planNoticeCard}>
                <View style={s.planNoticeRow}>
                  <Ionicons name="clipboard-outline" size={24} color="rgba(235,235,245,0.7)" />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.planNoticeTitle}>No routines yet.</Text>
                    <Text style={s.planNoticeSub}>Make one, or grab the starter plan to get going.</Text>
                  </View>
                </View>
                <View style={{ marginTop: 12, flexDirection: "row", gap: 10 }}>
                  <Pressable style={s.tintedLoadBtn} onPress={handleLoadStarterPlan}>
                    <Ionicons name="clipboard-outline" size={16} color="#30d158" />
                    <Text style={s.tintedLoadBtnText}>Load starter plan</Text>
                  </Pressable>
                  <Pressable
                    style={s.plainNewRoutineBtn}
                    onPress={() => setCreateRoutineModalVisible(true)}
                  >
                    <Ionicons name="add" size={16} color="rgba(235,235,245,0.8)" />
                    <Text style={s.plainNewRoutineBtnText}>New routine</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Section: This week */}
            <Text style={s.secHeaderLabel}>This week</Text>
            <View style={s.planDaysListCard}>
              {[0, 1, 2, 3, 4, 5, 6].map((dayIdx) => {
                const isToday = dayIdx === currentDayIdx;
                const routineId = weeklySchedule[dayIdx];
                const routine = allRoutinesList.find((r) => r.id === routineId);

                return (
                  <Pressable
                    key={dayIdx}
                    style={[s.planDayItemRow, dayIdx > 0 && s.planDayBorderTop]}
                    onPress={() => setAssignDayModalVisible(dayIdx)}
                  >
                    {/* Day Abbreviation: Mo, Tu, We, Th, Fr, Sa, Su. Green if today! */}
                    <Text style={[s.planDayNameText, isToday && s.planDayNameToday]}>
                      {DAY_SHORT[dayIdx]}
                    </Text>

                    {/* Icon: moon or routine glyph */}
                    <View style={[s.planDayIconWrap, routine && s.planDayIconWrapRoutine]}>
                      <Ionicons
                        name={routine ? "barbell" : "moon"}
                        size={16}
                        color={routine ? "#30d158" : "rgba(235,235,245,0.5)"}
                      />
                    </View>

                    {/* Content */}
                    <View style={s.planDayContent}>
                      <Text style={s.planDayTitle}>
                        {routine ? routine.name : "Rest day"}
                      </Text>
                      <Text style={s.planDaySub}>
                        {routine ? `${getRoutineExerciseCount(routine)} exercises` : "Tap to plan something"}
                      </Text>
                    </View>

                    {/* Right Chevron */}
                    <Ionicons name="chevron-forward" size={16} color="rgba(235,235,245,0.3)" />
                  </Pressable>
                );
              })}
            </View>

            {/* Bottom Footnote */}
            <Text style={s.planBottomFootnote}>
              Want two routines on one day? Tap the day and pick both.
            </Text>
          </View>
        )}

        {/* Routines Sub-View */}
        {planSegment === "routines" && (
          <View style={{ marginTop: 14 }}>
            {allRoutinesList.length > 0 ? (
              allRoutinesList.map((rt) => (
                <Pressable
                  key={rt.id}
                  style={s.routineItemCard}
                  onPress={() => {
                    setSelectedRoutineDetail(rt);
                    setSubView("routine-detail");
                  }}
                >
                  <View style={s.routineItemLeft}>
                    <Ionicons name={resolveRoutineIcon(rt.emoji)} size={20} color="#30d158" />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={s.routineItemName}>{rt.name}</Text>
                      <Text style={s.routineItemSub}>
                        {getRoutineExerciseCount(rt) + " exercises · " + (Array.isArray(rt.targetMuscles) ? rt.targetMuscles.join(", ") : (rt.targetMuscles || "Full Body"))}
                      </Text>
                    </View>
                  </View>
                  <Pressable style={s.smallStartBtn} onPress={() => handleStartWorkout(rt)}>
                    <Ionicons name="play" size={13} color="#000000" />
                    <Text style={s.smallStartBtnText}>Start</Text>
                  </Pressable>
                </Pressable>
              ))
            ) : (
              <View style={s.emptyNoticeBox}>
                <Text style={s.emptyNoticeText}>No routine templates yet. Grab the starter plan or create your own.</Text>
                <Pressable style={[s.primaryActionBtn, { marginTop: 12 }]} onPress={handleLoadStarterPlan}>
                  <Text style={s.primaryActionBtnText}>Load Starter Routines</Text>
                </Pressable>
              </View>
            )}

            <Pressable
              style={s.createRoutineOutlineBtn}
              onPress={() => setCreateRoutineModalVisible(true)}
            >
              <Ionicons name="add-circle-outline" size={20} color="#30d158" />
              <Text style={s.createRoutineOutlineText}>Create Custom Routine</Text>
            </Pressable>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // TAB 3: START WORKOUT (Exact Pixel-Perfect Match to User Screenshot 3)
  // ══════════════════════════════════════════════════════════════════════
  const renderWorkoutScreen = () => {
    // Case 1: Workout is active in progress
    if (activeSession) {
      return (
        <View style={s.fullScreenContainer}>
          {/* Sticky Workout Top Header */}
          <View style={s.workoutStickyHeader}>
            <Pressable style={s.iconBtn} onPress={() => setActiveTab("home")}>
              <Ionicons name="chevron-down" size={22} color="#ffffff" />
            </Pressable>

            <View style={s.workoutHeaderCenter}>
              <TextInput
                style={s.workoutTitleInput}
                value={workoutTitleEdit}
                onChangeText={setWorkoutTitleEdit}
                placeholder="Workout Name"
                placeholderTextColor="rgba(235,235,245,0.4)"
              />
              <Text style={s.workoutLiveTimer}>{formatStopwatch(sessionDurationSec)}</Text>
            </View>

            <Pressable style={s.finishWorkoutBtn} onPress={() => setFinishModalVisible(true)}>
              <Text style={s.finishWorkoutBtnText}>Finish</Text>
            </Pressable>
          </View>

          <ScrollView style={s.screenScroll} contentContainerStyle={s.workoutScrollContent} showsVerticalScrollIndicator={false}>
            {/* Exercises List in current workout */}
            {(activeSession.exercises || []).map((ex, exIdx) => {
              return (
                <View key={ex.id || exIdx} style={s.exerciseWorkoutCard}>
                  {/* Exercise Card Header */}
                  <View style={s.exCardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.exCardTitle}>{ex.name}</Text>
                      <Text style={s.exCardSub}>
                        {ex.target + " · " + ex.equipment}
                      </Text>
                    </View>
                    <Pressable
                      style={s.exCardMenuBtn}
                      onPress={() => handleRemoveExercise(exIdx)}
                    >
                      <Ionicons name="trash-outline" size={17} color="#ff453a" />
                    </Pressable>
                  </View>

                  {/* Sets Table */}
                  <View style={s.setTableHeader}>
                    <Text style={[s.setTh, { width: 44 }]}>SET</Text>
                    <Text style={[s.setTh, { flex: 1.2 }]}>PREVIOUS</Text>
                    <Text style={[s.setTh, { width: 68 }]}>{unit.toUpperCase()}</Text>
                    <Text style={[s.setTh, { width: 68 }]}>REPS</Text>
                    <Text style={[s.setTh, { width: 44, textAlign: "center" }]}>✓</Text>
                  </View>

                  {ex.sets.map((st, stIdx) => {
                    const isDone = st.completed;
                    return (
                      <View key={stIdx} style={[s.setTableRow, isDone && s.setTableRowDone]}>
                        {/* Set Tag */}
                        <View style={s.setColNumber}>
                          <Text style={[s.setNumText, isDone && s.setNumTextDone]}>
                            {st.isWarmup ? "W" : stIdx + 1}
                          </Text>
                        </View>

                        {/* Previous Hint */}
                        <View style={{ flex: 1.2 }}>
                          <Text style={s.setPrevText}>
                            {st.weightKg > 0 ? st.weightKg + "kg × " + st.reps : "–"}
                          </Text>
                        </View>

                        {/* Weight Input */}
                        <View style={{ width: 68 }}>
                          <TextInput
                            style={[s.setInput, isDone && s.setInputDone]}
                            keyboardType="numeric"
                            defaultValue={st.weightKg > 0 ? String(st.weightKg) : ""}
                            placeholder="0"
                            placeholderTextColor="rgba(235,235,245,0.3)"
                            onEndEditing={(e) => handleUpdateSetWeight(exIdx, stIdx, e.nativeEvent.text)}
                          />
                        </View>

                        {/* Reps Input */}
                        <View style={{ width: 68 }}>
                          <TextInput
                            style={[s.setInput, isDone && s.setInputDone]}
                            keyboardType="numeric"
                            defaultValue={st.reps > 0 ? String(st.reps) : ""}
                            placeholder="0"
                            placeholderTextColor="rgba(235,235,245,0.3)"
                            onEndEditing={(e) => handleUpdateSetReps(exIdx, stIdx, e.nativeEvent.text)}
                          />
                        </View>

                        {/* Complete Checkbox */}
                        <Pressable
                          style={[s.setCheckBtn, isDone && s.setCheckBtnDone]}
                          onPress={() => handleToggleSetComplete(exIdx, stIdx)}
                        >
                          <Ionicons
                            name="checkmark"
                            size={18}
                            color={isDone ? "#000000" : "rgba(235,235,245,0.4)"}
                          />
                        </Pressable>
                      </View>
                    );
                  })}

                  {/* Add Set Button */}
                  <Pressable style={s.addSetRowBtn} onPress={() => handleAddSet(exIdx)}>
                    <Ionicons name="add" size={16} color="#30d158" />
                    <Text style={s.addSetRowText}>Add Set</Text>
                  </Pressable>
                </View>
              );
            })}

            {/* Workout Actions */}
            <Pressable
              style={s.addExerciseWorkoutBtn}
              onPress={() => setAddExerciseModalVisible(true)}
            >
              <Ionicons name="add-circle" size={20} color="#30d158" />
              <Text style={s.addExerciseWorkoutText}>Add Exercise</Text>
            </Pressable>

            <Pressable style={s.discardWorkoutBtn} onPress={handleCancelWorkout}>
              <Text style={s.discardWorkoutText}>Cancel Workout</Text>
            </Pressable>

            <View style={{ height: 130 }} />
          </ScrollView>
        </View>
      );
    }

    // Case 2: No active workout -> Start Chooser (Exact match to Screenshot 3)
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const currentDayName = dayNames[new Date().getDay()];

    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        {/* Header: Start workout + Subtitle */}
        <View style={s.header}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable
              style={s.backBtnSmall}
              onPress={() => {
                if (navigation?.canGoBack()) {
                  navigation.goBack();
                } else {
                  navigation?.navigate("HomeDashboard" as any);
                }
              }}
              hitSlop={12}
            >
              <Ionicons name="arrow-back" size={20} color="#ffffff" />
            </Pressable>
            <View>
              <Text style={s.headerTitle}>Start workout</Text>
              <Text style={s.headerSubtitle}>
                {todayRoutine
                  ? `${currentDayName} · today is ${todayRoutine.name}`
                  : `${currentDayName} · rest day, but no one’s stopping you`}
              </Text>
            </View>
          </View>
        </View>

        {/* If Today has a routine planned */}
        {todayRoutine && (
          <View style={[s.card, { borderColor: "#30d158", borderWidth: 1 }]}>
            <Text style={[s.cardEyebrow, { color: "#30d158" }]}>TODAY'S PLAN</Text>
            <View style={s.rowBetween}>
              <View>
                <Text style={s.routineName}>{todayRoutine.name}</Text>
                <Text style={s.routineSub}>{getRoutineExerciseCount(todayRoutine)} exercises</Text>
              </View>
              <Ionicons name={resolveRoutineIcon(todayRoutine.emoji)} size={26} color="#30d158" />
            </View>
            <Pressable
              style={[s.primaryActionBtn, { marginTop: 14 }]}
              onPress={() => handleStartWorkout(todayRoutine)}
            >
              <Ionicons name="play" size={18} color="#000000" />
              <Text style={s.primaryActionBtnText}>Start {todayRoutine.name}</Text>
            </Pressable>
          </View>
        )}

        {/* Other routines list if any */}
        {allRoutinesList.length > 0 && (
          <View style={{ marginTop: 12 }}>
            <Text style={s.secHeaderLabel}>Other routines</Text>
            {allRoutinesList.map((rt) => (
              <Pressable
                key={rt.id}
                style={s.routineItemCard}
                onPress={() => handleStartWorkout(rt)}
              >
                <View style={s.routineItemLeft}>
                  <Ionicons name={resolveRoutineIcon(rt.emoji)} size={20} color="#30d158" />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.routineItemName}>{rt.name}</Text>
                    <Text style={s.routineItemSub}>{getRoutineExerciseCount(rt)} exercises</Text>
                  </View>
                </View>
                <View style={s.smallStartBtn}>
                  <Ionicons name="play" size={13} color="#000000" />
                  <Text style={s.smallStartBtnText}>Start</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        <View style={{ height: 16 }} />

        {/* Button: Freestyle workout (pick as you go) */}
        <Pressable
          style={s.freestyleCardBtn}
          onPress={() => handleStartWorkout()}
        >
          <Ionicons name="shuffle" size={18} color="#30d158" />
          <Text style={s.freestyleCardText}>Freestyle workout (pick as you go)</Text>
        </Pressable>

        {/* Big Solid Green Button: Build a plan first (shown when no routines exist) */}
        {!starterPlanLoaded && allRoutinesList.length === 0 && (
          <Pressable
            style={s.buildPlanFirstBtn}
            onPress={() => {
              setActiveTab("plan");
              setPlanSegment("schedule");
            }}
          >
            <Text style={s.buildPlanFirstText}>Build a plan first</Text>
          </Pressable>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // TAB 4: STATS SCREEN (Exact Pixel-Perfect Match to User Screenshot 4)
  // ══════════════════════════════════════════════════════════════════════
  const renderStatsScreen = () => {
    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        {/* Header: Stats + Progress & history + Report & History Icons */}
        <View style={s.header}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable
              style={s.backBtnSmall}
              onPress={() => {
                if (navigation?.canGoBack()) {
                  navigation.goBack();
                } else {
                  navigation?.navigate("HomeDashboard" as any);
                }
              }}
              hitSlop={12}
            >
              <Ionicons name="arrow-back" size={20} color="#ffffff" />
            </Pressable>
            <View>
              <Text style={s.headerTitle}>Stats</Text>
              <Text style={s.headerSubtitle}>Progress & history</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              style={s.iconBtn}
              onPress={() => Alert.alert("Report", "Weekly performance summary will appear here.")}
            >
              <Ionicons name="document-text-outline" size={20} color="#ffffff" />
            </Pressable>
            <Pressable style={s.iconBtn} onPress={() => setSubView("history")}>
              <Ionicons name="time-outline" size={20} color="#ffffff" />
            </Pressable>
          </View>
        </View>

        {/* ── 2x2 GRID KPI TILES (Matching Screenshot 4) ── */}
        <View style={s.kpiGrid2x2}>
          <View style={s.kpiRow}>
            {/* Tile 1: Workouts */}
            <View style={s.kpiTile}>
              <Text style={s.kpiTileLabel}>Workouts</Text>
              <Text style={s.kpiTileValue}>{completedSessions.length}</Text>
            </View>
            {/* Tile 2: This month */}
            <View style={s.kpiTile}>
              <Text style={s.kpiTileLabel}>This month</Text>
              <Text style={s.kpiTileValue}>
                {completedSessions.filter((s) => {
                  const d = new Date(s.startTime);
                  const now = new Date();
                  return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
                }).length}
              </Text>
            </View>
          </View>

          <View style={s.kpiRow}>
            {/* Tile 3: Week streak */}
            <View style={s.kpiTile}>
              <Text style={s.kpiTileLabel}>Week streak</Text>
              <Text style={s.kpiTileValue}>{completedSessions.length > 0 ? "1" : "0"}</Text>
            </View>
            {/* Tile 4: Weight 30d */}
            <View style={s.kpiTile}>
              <Text style={s.kpiTileLabel}>Weight 30d</Text>
              <Text style={s.kpiTileValue}>{weightDiff !== null ? `${weightDiff > 0 ? "+" : ""}${weightDiff} ${unit}` : "–"}</Text>
            </View>
          </View>
        </View>

        {/* ── CARD 1: ACTIVITY (LAST 12 MONTHS) HEATMAP ── */}
        <View style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.cardHeadTitle}>Activity (last 12 months)</Text>
            <View style={s.heatmapToggleRow}>
              <Pressable
                style={[s.heatmapToggleBtn, statsMetric === "time" && s.heatmapToggleBtnActive]}
                onPress={() => setStatsMetric("time")}
              >
                <Text style={[s.heatmapToggleText, statsMetric === "time" && s.heatmapToggleTextActive]}>
                  Time
                </Text>
              </Pressable>
              <Pressable
                style={[s.heatmapToggleBtn, statsMetric === "volume" && s.heatmapToggleBtnActive]}
                onPress={() => setStatsMetric("volume")}
              >
                <Text style={[s.heatmapToggleText, statsMetric === "volume" && s.heatmapToggleTextActive]}>
                  Volume
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Month Labels */}
          <View style={s.monthLabelRow}>
            {["Jul", "Aug", "Sep", "Oct", "Nov"].map((m, i) => (
              <Text key={i} style={s.monthLabelText}>{m}</Text>
            ))}
          </View>

          {/* Heatmap Grid */}
          <View style={s.heatmapGridContainer}>
            {Array.from({ length: 22 }).map((_, colIdx) => (
              <View key={colIdx} style={s.heatmapCol}>
                {Array.from({ length: 7 }).map((_, rowIdx) => {
                  const isCurrentDay = colIdx === 21 && rowIdx === (new Date().getDay() === 0 ? 6 : new Date().getDay() - 1);
                  return (
                    <View
                      key={rowIdx}
                      style={[
                        s.heatmapCell,
                        isCurrentDay && s.heatmapCellTodayOutline,
                      ]}
                    />
                  );
                })}
              </View>
            ))}
          </View>
        </View>

        {/* ── CARD 2: BODY MEASUREMENTS (With Open > Green Button) ── */}
        <View style={s.card}>
          <View style={s.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={s.cardHeadTitle}>Body measurements</Text>
              <Text style={s.cardSubLabel}>Chest, waist, hips, biceps & caliper stats</Text>
            </View>
            <Pressable
              style={s.greenPillOpenBtn}
              onPress={() => setSubView("measurements")}
            >
              <Text style={s.greenPillOpenText}>Open ›</Text>
            </Pressable>
          </View>
        </View>

        {/* ── CARD 3: BODY WEIGHT (With Range Selectors 1M 3M 1Y All) ── */}
        <View style={s.card}>
          <View style={s.cardHeadRow}>
            <Text style={s.cardHeadTitle}>Body weight</Text>
            <View style={s.cardHeadRightActions}>
              <Pressable style={s.goalTextBtn} onPress={() => setGoalModalVisible(true)}>
                <Ionicons name="radio-button-on" size={13} color="#ffd60a" />
                <Text style={s.goalTextBtnLabel}>{targetWeight ? `${targetWeight} ${unit}` : "Goal"}</Text>
              </Pressable>
              <Pressable style={s.logSmallPillBtn} onPress={() => setWeightModalVisible(true)}>
                <Ionicons name="add" size={14} color="#30d158" />
                <Text style={s.logSmallPillText}>Log</Text>
              </Pressable>
            </View>
          </View>

          {/* Range Buttons: 1M | 3M | 1Y | All */}
          <View style={s.rangeSegmentRow}>
            {(["1M", "3M", "1Y", "All"] as const).map((r) => (
              <Pressable
                key={r}
                style={[s.rangeBtn, bwRange === r && s.rangeBtnActive]}
                onPress={() => setBwRange(r)}
              >
                <Text style={[s.rangeBtnText, bwRange === r && s.rangeBtnTextActive]}>{r}</Text>
              </Pressable>
            ))}
          </View>

          {/* Chart or No Data Yet */}
          <View style={s.emptyStatsChartBox}>
            <Text style={s.emptyStatsChartText}>No data yet</Text>
          </View>
        </View>

        {/* ── CARD 4: EXERCISE PROGRESS ── */}
        <View style={s.card}>
          <Text style={s.cardHeadTitle}>Exercise progress</Text>
          <View style={s.exercisePickerRow}>
            <Ionicons name="barbell-outline" size={16} color="rgba(235,235,245,0.6)" />
            <Text style={s.exercisePickerText}>Incline Dumbbell Press</Text>
            <Ionicons name="chevron-down" size={14} color="rgba(235,235,245,0.4)" />
          </View>

          {/* Range Buttons */}
          <View style={[s.rangeSegmentRow, { marginTop: 10 }]}>
            {(["1M", "3M", "1Y", "All"] as const).map((r) => (
              <Pressable
                key={r}
                style={[s.rangeBtn, exProgressRange === r && s.rangeBtnActive]}
                onPress={() => setExProgressRange(r)}
              >
                <Text style={[s.rangeBtnText, exProgressRange === r && s.rangeBtnTextActive]}>{r}</Text>
              </Pressable>
            ))}
          </View>

          <View style={s.emptyStatsChartBox}>
            <Text style={s.emptyStatsChartText}>Fewer than two workouts in this period. Pick a longer one.</Text>
          </View>
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // TAB 5: EXERCISES LIBRARY (Exact Pixel-Perfect Match to User Screenshot 5)
  // ══════════════════════════════════════════════════════════════════════
  const renderExerciseScreen = () => {
    // 3 Chip Rows matching exact catalogue filters
    const ROW_1_BODYPARTS = [
      { id: "all", label: "All" },
      { id: "back", label: "Back" },
      { id: "cardio", label: "Cardio" },
      { id: "chest", label: "Chest" },
      { id: "lower arms", label: "Lower Arms" },
      { id: "lower legs", label: "Lower Legs" },
      { id: "neck", label: "Neck" },
      { id: "shoulders", label: "Shoulders" },
      { id: "upper arms", label: "Upper Arms" },
      { id: "upper legs", label: "Upper Legs" },
      { id: "waist", label: "Waist" },
    ];

    const ROW_2_TYPES = [
      { id: "any", label: "Any type" },
      { id: "strength", label: "Strength" },
      { id: "calisthenics", label: "Calisthenics" },
      { id: "cardio", label: "Cardio" },
      { id: "stretching", label: "Stretching" },
      { id: "olympic", label: "Olympic Weightlifting" },
      { id: "plyometrics", label: "Plyometrics" },
    ];

    const ROW_3_EQUIPMENT = [
      { id: "any", label: "Any equipment" },
      { id: "body weight", label: "Body Weight" },
      { id: "dumbbell", label: "Dumbbell" },
      { id: "barbell", label: "Barbell" },
      { id: "cable", label: "Cable" },
      { id: "machine", label: "Machine" },
      { id: "kettlebell", label: "Kettlebell" },
      { id: "band", label: "Resistance Band" },
    ];

    return (
      <View style={s.fullScreenContainer}>
        {/* Header: Exercises + 5632 exercises with animations + By muscle button */}
        <View style={[s.header, { paddingHorizontal: 16, paddingTop: Platform.OS === "android" ? 36 : 48 }]}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable
              style={s.backBtnSmall}
              onPress={() => {
                if (navigation?.canGoBack()) {
                  navigation.goBack();
                } else {
                  navigation?.navigate("HomeDashboard" as any);
                }
              }}
              hitSlop={12}
            >
              <Ionicons name="arrow-back" size={20} color="#ffffff" />
            </Pressable>
            <View>
              <Text style={s.headerTitle}>Exercises</Text>
              <Text style={s.headerSubtitle}>5632 exercises with animations</Text>
            </View>
          </View>
          <Pressable style={s.byMusclePillBtn} onPress={() => setSubView("muscles")}>
            <Ionicons name="person-outline" size={14} color="#30d158" />
            <Text style={s.byMusclePillText}>By muscle</Text>
          </Pressable>
        </View>

        {/* Search Bar with Grid Toggle Icon ⊞ */}
        <View style={s.libSearchRow}>
          <View style={s.libSearchBar}>
            <Ionicons name="search" size={17} color="rgba(235, 235, 245, 0.4)" />
            <TextInput
              style={s.libSearchInput}
              placeholder="Search 5632 exercises"
              placeholderTextColor="rgba(235, 235, 245, 0.4)"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery("")}>
                <Ionicons name="close-circle" size={16} color="rgba(235, 235, 245, 0.4)" />
              </Pressable>
            )}
          </View>
          <Pressable style={s.gridToggleBtn} onPress={() => Alert.alert("View Options", "Toggle list/cards display mode.")}>
            <Ionicons name="grid-outline" size={18} color="rgba(235, 235, 245, 0.8)" />
          </Pressable>
        </View>

        {/* 3 Horizontal Filter Chip Rows */}
        <View style={{ marginBottom: 8 }}>
          {/* Row 1: Body Parts */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsRowScroll}>
            {ROW_1_BODYPARTS.map((bp) => {
              const active = selectedBodyPart === bp.id;
              return (
                <Pressable
                  key={bp.id}
                  style={[s.libChip, active && s.libChipActive]}
                  onPress={() => setSelectedBodyPart(bp.id)}
                >
                  <Text style={[s.libChipText, active && s.libChipTextActive]}>{bp.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Row 2: Type */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chipsRowScroll, { marginTop: 6 }]}>
            {ROW_2_TYPES.map((tp) => {
              const active = selectedType === tp.id;
              return (
                <Pressable
                  key={tp.id}
                  style={[s.libChip, active && s.libChipActive]}
                  onPress={() => setSelectedType(tp.id)}
                >
                  <Text style={[s.libChipText, active && s.libChipTextActive]}>{tp.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Row 3: Equipment */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chipsRowScroll, { marginTop: 6 }]}>
            {ROW_3_EQUIPMENT.map((eq) => {
              const active = selectedEquipment === eq.id;
              return (
                <Pressable
                  key={eq.id}
                  style={[s.libChip, active && s.libChipActive]}
                  onPress={() => setSelectedEquipment(eq.id)}
                >
                  <Text style={[s.libChipText, active && s.libChipTextActive]}>{eq.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Exercise List */}
        <ScrollView style={s.screenScroll} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}>
          {/* Card: Create your own exercise */}
          <Pressable
            style={s.createCustomExCard}
            onPress={() => Alert.alert("Create Exercise", "Create custom exercise name, muscle target, and equipment.")}
          >
            <View style={s.createExIconWrap}>
              <Ionicons name="add-circle-outline" size={24} color="#ffffff" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={s.createExTitle}>Create your own exercise</Text>
              <Text style={s.createExSub}>Custom exercises show up in your library and stats just like built-in ones.</Text>
            </View>
            <Ionicons name="add" size={20} color="rgba(235, 235, 245, 0.5)" />
          </Pressable>

          {/* Filtered Exercise Items */}
          {filteredExercises.slice(0, 50).map((ex) => (
            <Pressable
              key={ex.id}
              style={s.exerciseItemCard}
              onPress={() => setDetailExercise(ex)}
            >
              {/* White Square Icon Box on Left */}
              <View style={s.exerciseThumbnailBox}>
                <Ionicons name="barbell" size={22} color="#1c1c1e" />
              </View>

              {/* Title & Subtitle */}
              <View style={s.exerciseItemContent}>
                <Text style={s.exerciseItemName}>{ex.name}</Text>
                <Text style={s.exerciseItemSub}>
                  {ex.target + " · " + ex.equipment}
                </Text>
              </View>

              {/* + Plan Green Button on Right */}
              <Pressable
                style={s.addPlanBtn}
                onPress={() => setExerciseToPlan(ex)}
              >
                <Text style={s.addPlanBtnText}>+ Plan</Text>
              </Pressable>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // BOTTOM TAB BAR (#tabbar — Elevated Green Play Circle)
  // ══════════════════════════════════════════════════════════════════════
  const renderBottomTabBar = () => {
    const isLive = activeSession !== null;
    return (
      <View style={s.tabBar}>
        {/* 1. Home */}
        <Pressable
          style={s.tabItem}
          onPress={() => {
            setActiveTab("home");
            setSubView("none");
          }}
        >
          <Ionicons
            name={activeTab === "home" && subView === "none" ? "home" : "home-outline"}
            size={22}
            color={activeTab === "home" && subView === "none" ? "#30d158" : "rgba(235, 235, 245, 0.45)"}
          />
          <Text
            style={[
              s.tabLabel,
              activeTab === "home" && subView === "none" && s.tabLabelActive,
            ]}
          >
            Home
          </Text>
        </Pressable>

        {/* 2. Plan */}
        <Pressable
          style={s.tabItem}
          onPress={() => {
            setActiveTab("plan");
            setSubView("none");
          }}
        >
          <Ionicons
            name={activeTab === "plan" && subView === "none" ? "calendar" : "calendar-outline"}
            size={22}
            color={activeTab === "plan" && subView === "none" ? "#30d158" : "rgba(235, 235, 245, 0.45)"}
          />
          <Text
            style={[
              s.tabLabel,
              activeTab === "plan" && subView === "none" && s.tabLabelActive,
            ]}
          >
            Plan
          </Text>
        </Pressable>

        {/* 3. Center Elevated Start Button */}
        <Pressable
          style={s.startTabBtn}
          onPress={() => {
            setActiveTab("workout");
            setSubView("none");
          }}
        >
          <View style={[s.startCircle, isLive && s.startCircleActive]}>
            <Ionicons name="play" size={24} color="#000000" />
          </View>
          <Text style={[s.startLabel, isLive && s.startLabelActive]}>
            {isLive ? formatStopwatch(sessionDurationSec) : "Start"}
          </Text>
        </Pressable>

        {/* 4. Stats */}
        <Pressable
          style={s.tabItem}
          onPress={() => {
            setActiveTab("stats");
            setSubView("none");
          }}
        >
          <Ionicons
            name={activeTab === "stats" && subView === "none" ? "stats-chart" : "stats-chart-outline"}
            size={22}
            color={activeTab === "stats" && subView === "none" ? "#30d158" : "rgba(235, 235, 245, 0.45)"}
          />
          <Text
            style={[
              s.tabLabel,
              activeTab === "stats" && subView === "none" && s.tabLabelActive,
            ]}
          >
            Stats
          </Text>
        </Pressable>

        {/* 5. Exercises */}
        <Pressable
          style={s.tabItem}
          onPress={() => {
            setActiveTab("exercise");
            setSubView("none");
          }}
        >
          <Ionicons
            name={activeTab === "exercise" && subView === "none" ? "barbell" : "barbell-outline"}
            size={22}
            color={activeTab === "exercise" && subView === "none" ? "#30d158" : "rgba(235, 235, 245, 0.45)"}
          />
          <Text
            style={[
              s.tabLabel,
              activeTab === "exercise" && subView === "none" && s.tabLabelActive,
            ]}
          >
            Exercises
          </Text>
        </Pressable>
      </View>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // FLOATING REST TIMER BAR
  // ══════════════════════════════════════════════════════════════════════
  const renderRestTimerBar = () => {
    if (restTimerSeconds === null) return null;
    const progress = Math.min(1, restTimerSeconds / restTimerTotal);

    return (
      <View style={s.restTimerContainer}>
        <View style={s.restTimerCard}>
          <View style={s.restTimerProgressTrack}>
            <View style={[s.restTimerProgressBar, { width: `${progress * 100}%` }]} />
          </View>
          <View style={s.restTimerRow}>
            <View style={s.restTimerLeft}>
              <Ionicons name="timer-outline" size={20} color="#30d158" />
              <Text style={s.restTimerTime}>{formatStopwatch(restTimerSeconds)}</Text>
              <Text style={s.restTimerLabel}>Rest</Text>
            </View>

            <View style={s.restTimerControls}>
              <Pressable
                style={s.restAdjustBtn}
                onPress={() => setRestTimerSeconds((p) => (p !== null ? Math.max(5, p - 15) : 5))}
              >
                <Text style={s.restAdjustText}>-15</Text>
              </Pressable>
              <Pressable
                style={s.restAdjustBtn}
                onPress={() => setRestTimerSeconds((p) => (p !== null ? p + 30 : 30))}
              >
                <Text style={s.restAdjustText}>+30</Text>
              </Pressable>
              <Pressable
                style={s.restAdjustBtn}
                onPress={() => setRestTimerPaused((p) => !p)}
              >
                <Ionicons name={restTimerPaused ? "play" : "pause"} size={14} color="#ffffff" />
              </Pressable>
              <Pressable
                style={s.restSkipBtn}
                onPress={() => setRestTimerSeconds(null)}
              >
                <Text style={s.restSkipText}>Skip</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // MODALS & SUBVIEWS
  // ══════════════════════════════════════════════════════════════════════

  // Gym Check-in Modal
  const renderCheckinModal = () => (
    <Modal visible={checkinModalVisible} transparent animationType="fade">
      <View style={s.modalOverlay}>
        <View style={s.checkinModalBox}>
          <View style={s.rowBetween}>
            <Text style={s.modalTitle}>Gym Check-in</Text>
            <Pressable onPress={() => setCheckinModalVisible(false)}>
              <Ionicons name="close" size={22} color="#ffffff" />
            </Pressable>
          </View>

          <View style={s.qrMockBox}>
            <Svg width={180} height={180} viewBox="0 0 180 180">
              <Rect x="0" y="0" width="180" height="180" fill="#ffffff" rx="12" />
              {/* Corner position markers */}
              <Rect x="15" y="15" width="45" height="45" fill="#000000" />
              <Rect x="25" y="25" width="25" height="25" fill="#ffffff" />
              <Rect x="30" y="30" width="15" height="15" fill="#000000" />

              <Rect x="120" y="15" width="45" height="45" fill="#000000" />
              <Rect x="130" y="25" width="25" height="25" fill="#ffffff" />
              <Rect x="135" y="30" width="15" height="15" fill="#000000" />

              <Rect x="15" y="120" width="45" height="45" fill="#000000" />
              <Rect x="25" y="130" width="25" height="25" fill="#ffffff" />
              <Rect x="30" y="135" width="15" height="15" fill="#000000" />

              {/* Data pattern squares */}
              <Rect x="75" y="25" width="10" height="10" fill="#000000" />
              <Rect x="95" y="35" width="15" height="10" fill="#000000" />
              <Rect x="75" y="75" width="30" height="30" fill="#000000" />
              <Rect x="120" y="75" width="15" height="15" fill="#000000" />
              <Rect x="30" y="80" width="20" height="10" fill="#000000" />
              <Rect x="135" y="135" width="25" height="25" fill="#000000" />
              <Rect x="80" y="130" width="25" height="10" fill="#000000" />
            </Svg>
          </View>

          <Text style={s.qrMemberCode}>OG-8921-X9</Text>
          <Text style={s.qrSub}>Scan at the turnstile or club reception for access</Text>

          <Pressable style={s.modalSaveBtn} onPress={() => setCheckinModalVisible(false)}>
            <Text style={s.modalSaveText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );

  // Goal Weight Modal
  const renderGoalModal = () => (
    <Modal visible={goalModalVisible} transparent animationType="fade">
      <View style={s.modalOverlay}>
        <View style={s.modalBox}>
          <Text style={s.modalTitle}>Set Target Goal</Text>
          <Text style={s.modalSub}>Enter your target weight in {unit}:</Text>
          <TextInput
            style={s.modalInput}
            keyboardType="numeric"
            placeholder="e.g. 72.0"
            placeholderTextColor="rgba(235, 235, 245, 0.4)"
            value={newGoalInput}
            onChangeText={setNewGoalInput}
            autoFocus
          />
          <View style={s.modalBtnRow}>
            <Pressable style={s.modalCancelBtn} onPress={() => setGoalModalVisible(false)}>
              <Text style={s.modalCancelText}>Cancel</Text>
            </Pressable>
            <Pressable style={s.modalSaveBtn} onPress={handleSaveGoal}>
              <Text style={s.modalSaveText}>Save Goal</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );

  // Log Bodyweight Modal
  const renderLogWeightModal = () => (
    <Modal visible={weightModalVisible} transparent animationType="fade">
      <View style={s.modalOverlay}>
        <View style={s.modalBox}>
          <Text style={s.modalTitle}>Log Bodyweight</Text>
          <Text style={s.modalSub}>Enter your morning weight in {unit}:</Text>
          <TextInput
            style={s.modalInput}
            keyboardType="numeric"
            placeholder="e.g. 74.5"
            placeholderTextColor="rgba(235, 235, 245, 0.4)"
            value={newWeightInput}
            onChangeText={setNewWeightInput}
            autoFocus
          />
          <View style={s.modalBtnRow}>
            <Pressable style={s.modalCancelBtn} onPress={() => setWeightModalVisible(false)}>
              <Text style={s.modalCancelText}>Cancel</Text>
            </Pressable>
            <Pressable style={s.modalSaveBtn} onPress={handleSaveWeight}>
              <Text style={s.modalSaveText}>Save</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );

  // Choose Workout Sheet Modal
  const renderChooseWorkoutModal = () => (
    <Modal visible={chooseWorkoutModalVisible} transparent animationType="slide">
      <View style={s.modalOverlay}>
        <View style={[s.detailModalBox, { maxHeight: 500 }]}>
          <View style={s.rowBetween}>
            <Text style={s.detailModalTitle}>Choose Workout</Text>
            <Pressable onPress={() => setChooseWorkoutModalVisible(false)}>
              <Ionicons name="close" size={22} color="#ffffff" />
            </Pressable>
          </View>
          <Text style={s.detailModalSub}>Pick any routine or start a quick freestyle session</Text>

          <ScrollView style={{ marginTop: 12 }}>
            <Pressable style={s.routineItemCard} onPress={() => handleStartWorkout()}>
              <View style={s.routineItemLeft}>
                <Ionicons name="flash" size={20} color="#ff9f0a" />
                <View style={{ marginLeft: 12 }}>
                  <Text style={s.routineItemName}>Freestyle Workout</Text>
                  <Text style={s.routineItemSub}>Pick exercises as you go</Text>
                </View>
              </View>
              <View style={s.smallStartBtn}>
                <Ionicons name="play" size={13} color="#000000" />
                <Text style={s.smallStartBtnText}>Start</Text>
              </View>
            </Pressable>

            {allRoutinesList.map((rt) => (
              <Pressable key={rt.id} style={s.routineItemCard} onPress={() => handleStartWorkout(rt)}>
                <View style={s.routineItemLeft}>
                  <Ionicons name={resolveRoutineIcon(rt.emoji)} size={20} color="#30d158" />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.routineItemName}>{rt.name}</Text>
                    <Text style={s.routineItemSub}>{getRoutineExerciseCount(rt)} exercises</Text>
                  </View>
                </View>
                <View style={s.smallStartBtn}>
                  <Ionicons name="play" size={13} color="#000000" />
                  <Text style={s.smallStartBtnText}>Start</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  // Assign Day Routine Modal
  const renderAssignDayModal = () => {
    if (assignDayModalVisible === null) return null;
    const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const dayName = DAY_NAMES[assignDayModalVisible];

    return (
      <Modal visible={assignDayModalVisible !== null} transparent animationType="slide">
        <View style={s.modalOverlay}>
          <View style={[s.detailModalBox, { maxHeight: 520 }]}>
            <View style={s.rowBetween}>
              <Text style={s.detailModalTitle}>Plan for {dayName}</Text>
              <Pressable onPress={() => setAssignDayModalVisible(null)}>
                <Ionicons name="close" size={22} color="#ffffff" />
              </Pressable>
            </View>
            <Text style={s.detailModalSub}>Select routine for {dayName} or set as Rest Day</Text>

            <ScrollView style={{ marginTop: 12 }}>
              <Pressable
                style={s.routineItemCard}
                onPress={() => {
                  setWeeklySchedule((prev) => {
                    const up = { ...prev, [assignDayModalVisible]: null };
                    saveOpenGymSchedule(up);
                    return up;
                  });
                  setAssignDayModalVisible(null);
                }}
              >
                <View style={s.routineItemLeft}>
                  <Ionicons name="moon" size={20} color="rgba(235,235,245,0.6)" />
                  <View style={{ marginLeft: 12 }}>
                    <Text style={s.routineItemName}>Rest Day</Text>
                    <Text style={s.routineItemSub}>No scheduled workout</Text>
                  </View>
                </View>
                <Ionicons name="checkmark" size={18} color="#30d158" />
              </Pressable>

              {allRoutinesList.map((rt) => (
                <Pressable
                  key={rt.id}
                  style={s.routineItemCard}
                  onPress={() => {
                    setWeeklySchedule((prev) => {
                      const up = { ...prev, [assignDayModalVisible]: rt.id };
                      saveOpenGymSchedule(up);
                      return up;
                    });
                    setAssignDayModalVisible(null);
                  }}
                >
                  <View style={s.routineItemLeft}>
                    <Ionicons name={resolveRoutineIcon(rt.emoji)} size={20} color="#30d158" />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={s.routineItemName}>{rt.name}</Text>
                      <Text style={s.routineItemSub}>{getRoutineExerciseCount(rt)} exercises</Text>
                    </View>
                  </View>
                  {weeklySchedule[assignDayModalVisible] === rt.id && (
                    <Ionicons name="checkmark-circle" size={20} color="#30d158" />
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  };

  // Finish Workout Modal
  const renderFinishModal = () => (
    <Modal visible={finishModalVisible} transparent animationType="slide">
      <View style={s.modalOverlay}>
        <View style={s.finishModalBox}>
          <Ionicons name="trophy-outline" size={44} color="#f59e0b" style={{ marginBottom: 10 }} />
          <Text style={s.finishModalTitle}>Workout Complete!</Text>
          <Text style={s.finishModalSub}>Outstanding effort today. Great job showing up!</Text>

          <View style={s.finishStatRow}>
            <View style={s.finishStatBox}>
              <Text style={s.finishStatVal}>{formatStopwatch(sessionDurationSec)}</Text>
              <Text style={s.finishStatLbl}>Duration</Text>
            </View>
            <View style={s.finishStatBox}>
              <Text style={s.finishStatVal}>
                {((activeSession?.exercises || []).reduce((acc, ex) => {
                  return (
                    acc +
                    (ex.sets || [])
                      .filter((st) => st.completed)
                      .reduce((sAcc, st) => sAcc + (st.weightKg || 0) * (st.reps || 0), 0)
                  );
                }, 0) || 0) + " " + unit}
              </Text>
              <Text style={s.finishStatLbl}>Volume</Text>
            </View>
            <View style={s.finishStatBox}>
              <Text style={s.finishStatVal}>
                {(activeSession?.exercises || []).reduce((acc, ex) => acc + (ex.sets || []).filter((st) => st.completed).length, 0) || 0}
              </Text>
              <Text style={s.finishStatLbl}>Sets Done</Text>
            </View>
          </View>

          <TextInput
            style={s.finishNotesInput}
            placeholder="Workout notes (optional)..."
            placeholderTextColor="rgba(235, 235, 245, 0.4)"
            value={workoutNotes}
            onChangeText={setWorkoutNotes}
            multiline
          />

          <View style={s.modalBtnRow}>
            <Pressable style={s.modalCancelBtn} onPress={() => setFinishModalVisible(false)}>
              <Text style={s.modalCancelText}>Keep Training</Text>
            </Pressable>
            <Pressable style={s.modalSaveBtn} onPress={handleFinishWorkout}>
              <Text style={s.modalSaveText}>Save Workout</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );

  // Exercise Detail Modal
  const renderDetailExerciseModal = () => (
    <Modal visible={detailExercise !== null} transparent animationType="slide">
      <View style={s.modalOverlay}>
        <View style={s.detailModalBox}>
          <View style={s.rowBetween}>
            <Text style={s.detailModalTitle}>{detailExercise?.name}</Text>
            <Pressable onPress={() => setDetailExercise(null)}>
              <Ionicons name="close" size={22} color="#ffffff" />
            </Pressable>
          </View>

          <Text style={s.detailModalSub}>
            {(detailExercise?.target || "") + " · " + (detailExercise?.equipment || "")}
          </Text>

          <ScrollView style={{ maxHeight: 320, marginTop: 12 }}>
            <Text style={s.instructionsHeader}>EXECUTION INSTRUCTIONS</Text>
            {(detailExercise?.instructions || []).map((ins, i) => (
              <View key={i} style={s.instructionRow}>
                <Text style={s.instructionNumber}>{i + 1}</Text>
                <Text style={s.instructionText}>{ins}</Text>
              </View>
            ))}
          </ScrollView>

          <Pressable
            style={[s.primaryActionBtn, { marginTop: 16 }]}
            onPress={() => {
              if (detailExercise) {
                if (activeSession) {
                  addExerciseToActiveSession(detailExercise.id).then((up) => {
                    setActiveSession(up);
                    setDetailExercise(null);
                    setActiveTab("workout");
                  });
                } else {
                  handleStartWorkout();
                  setDetailExercise(null);
                }
              }
            }}
          >
            <Ionicons name="add" size={18} color="#000000" />
            <Text style={s.primaryActionBtnText}>
              {activeSession ? "Add to Current Workout" : "Start Empty Workout with This"}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );

  // Subview: Body Measurements
  const renderMeasurementsSubView = () => (
    <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent}>
      <View style={s.header}>
        <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
          <Ionicons name="chevron-back" size={22} color="#ffffff" />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={s.headerTitle}>Body Measurements</Text>
          <Text style={s.headerSubtitle}>Track circumference & body composition</Text>
        </View>
      </View>

      {["Chest", "Waist", "Hips", "Biceps", "Thighs", "Calves", "Body Fat %"].map((item) => (
        <View key={item} style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.howTrainTitle}>{item}</Text>
            <TextInput
              style={s.measurementInput}
              placeholder="– cm"
              placeholderTextColor="rgba(235, 235, 245, 0.3)"
              keyboardType="numeric"
            />
          </View>
        </View>
      ))}

      <Pressable
        style={[s.primaryActionBtn, { marginTop: 16 }]}
        onPress={() => {
          Alert.alert("Saved", "Measurements recorded.");
          setSubView("none");
        }}
      >
        <Text style={s.primaryActionBtnText}>Save Measurements</Text>
      </Pressable>
      <View style={{ height: 110 }} />
    </ScrollView>
  );

  // Subview: Muscle Fatigue / Recovery Map
  const renderMusclesSubView = () => (
    <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent}>
      <View style={s.header}>
        <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
          <Ionicons name="chevron-back" size={22} color="#ffffff" />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={s.headerTitle}>Muscle Recovery</Text>
          <Text style={s.headerSubtitle}>Fatigue decay based on training volume</Text>
        </View>
      </View>

      {muscleRecovery.map((item) => (
        <View key={item.name} style={s.card}>
          <View style={s.rowBetween}>
            <View>
              <Text style={s.howTrainTitle}>{item.name}</Text>
              <Text style={s.cardSubLabel}>{item.status}</Text>
            </View>
            <Text style={[s.bigWeightNumber, { fontSize: 20, color: item.color }]}>
              {item.recoveryPct}%
            </Text>
          </View>
          <View style={s.muscleProgressBarBg}>
            <View style={[s.muscleProgressBarFill, { width: `${item.recoveryPct}%`, backgroundColor: item.color }]} />
          </View>
        </View>
      ))}
      <View style={{ height: 110 }} />
    </ScrollView>
  );

  // Subview: Workout History
  const renderHistorySubView = () => (
    <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent}>
      <View style={s.header}>
        <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
          <Ionicons name="chevron-back" size={22} color="#ffffff" />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={s.headerTitle}>Workout History</Text>
          <Text style={s.headerSubtitle}>{completedSessions.length} total logged sessions</Text>
        </View>
      </View>

      {completedSessions.map((cs) => {
        const d = new Date(cs.startTime);
        return (
          <View key={cs.id} style={s.card}>
            <Text style={s.howTrainTitle}>{cs.routineName}</Text>
            <Text style={s.cardSubLabel}>
              {d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {cs.durationMins} mins · {cs.totalVolumeKg} {unit}
            </Text>
          </View>
        );
      })}
      <View style={{ height: 110 }} />
    </ScrollView>
  );

  // Subview: Settings
  const renderSettingsSubView = () => (
    <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent}>
      <View style={s.header}>
        <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
          <Ionicons name="chevron-back" size={22} color="#ffffff" />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={s.headerTitle}>Settings</Text>
          <Text style={s.headerSubtitle}>Preferences, units & notifications</Text>
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.cardEyebrow}>UNITS</Text>
        <View style={s.rowBetween}>
          <Text style={s.howTrainTitle}>Weight Unit</Text>
          <View style={s.howTrainToggle}>
            <Pressable
              style={[s.howTrainToggleBtn, unit === "kg" && s.howTrainToggleBtnActive]}
              onPress={() => setUnit("kg")}
            >
              <Text style={[s.howTrainToggleText, unit === "kg" && s.howTrainToggleTextActive]}>kg</Text>
            </Pressable>
            <Pressable
              style={[s.howTrainToggleBtn, unit === "lbs" && s.howTrainToggleBtnActive]}
              onPress={() => setUnit("lbs")}
            >
              <Text style={[s.howTrainToggleText, unit === "lbs" && s.howTrainToggleTextActive]}>lbs</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.cardEyebrow}>FEEDBACK</Text>
        <View style={s.rowBetween}>
          <Text style={s.howTrainTitle}>Vibrate on Rest Timer</Text>
          <Pressable
            style={[s.toggleTrack, vibrationEnabled && s.toggleTrackActive]}
            onPress={() => setVibrationEnabled((p) => !p)}
          >
            <View style={[s.toggleThumb, vibrationEnabled && s.toggleThumbActive]} />
          </Pressable>
        </View>
      </View>
      <View style={{ height: 110 }} />
    </ScrollView>
  );

  // Subview: Routine Detail
  const renderRoutineDetailSubView = () => {
    if (!selectedRoutineDetail) return null;
    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent}>
        <View style={s.header}>
          <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
            <Ionicons name="chevron-back" size={22} color="#ffffff" />
          </Pressable>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={s.headerTitle}>{selectedRoutineDetail.name}</Text>
            <Text style={s.headerSubtitle}>{getRoutineExerciseCount(selectedRoutineDetail)} exercises</Text>
          </View>
        </View>

        {getRoutineExercisesList(selectedRoutineDetail).map((ex, i) => (
          <View key={ex.id || i} style={s.card}>
            <Text style={s.howTrainTitle}>{ex.name}</Text>
            <Text style={s.cardSubLabel}>{ex.target} · {ex.equipment}</Text>
          </View>
        ))}

        <Pressable
          style={[s.primaryActionBtn, { marginTop: 14 }]}
          onPress={() => handleStartWorkout(selectedRoutineDetail)}
        >
          <Ionicons name="play" size={18} color="#000000" />
          <Text style={s.primaryActionBtnText}>Start This Workout</Text>
        </Pressable>
        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };


  // ── Add Exercise to Live Workout Modal ──
  const renderAddExerciseModal = () => {
    const filtered = OPENGYM_EXERCISES.filter((ex) =>
      exerciseModalSearch.trim() === "" ||
      ex.name.toLowerCase().includes(exerciseModalSearch.toLowerCase()) ||
      ex.target.toLowerCase().includes(exerciseModalSearch.toLowerCase())
    );

    return (
      <Modal visible={addExerciseModalVisible} transparent animationType="slide">
        <View style={s.modalOverlay}>
          <View style={[s.modalCard, { maxHeight: "85%", paddingBottom: 16 }]}>
            <View style={s.rowBetween}>
              <Text style={s.modalTitle}>Add Exercise</Text>
              <Pressable onPress={() => setAddExerciseModalVisible(false)}>
                <Ionicons name="close" size={22} color="#ffffff" />
              </Pressable>
            </View>

            <View style={[s.searchBarWrap, { marginTop: 12 }]}>
              <Ionicons name="search" size={16} color="rgba(235, 235, 245, 0.45)" />
              <TextInput
                style={s.searchInput}
                placeholder="Search exercises..."
                placeholderTextColor="rgba(235, 235, 245, 0.35)"
                value={exerciseModalSearch}
                onChangeText={setExerciseModalSearch}
              />
            </View>

            <ScrollView style={{ marginTop: 12 }}>
              {filtered.slice(0, 50).map((ex) => (
                <Pressable
                  key={ex.id}
                  style={s.exercisePickerItem}
                  onPress={async () => {
                    const updated = await addExerciseToActiveSession(ex.id);
                    setActiveSession(updated);
                    setAddExerciseModalVisible(false);
                    setExerciseModalSearch("");
                  }}
                >
                  <View style={s.exercisePickerItemIcon}>
                    <Ionicons name="barbell" size={18} color="#30d158" />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.exercisePickerItemTitle}>{ex.name}</Text>
                    <Text style={s.exercisePickerItemSub}>
                      {ex.target} · {ex.equipment}
                    </Text>
                  </View>
                  <Ionicons name="add-circle" size={22} color="#30d158" />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  };

  // ── Create Custom Routine Modal ──
  const renderCreateRoutineModal = () => {
    const iconOptions = ROUTINE_ICON_OPTIONS;

    return (
      <Modal visible={createRoutineModalVisible} transparent animationType="slide">
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.rowBetween}>
              <Text style={s.modalTitle}>Create Custom Routine</Text>
              <Pressable onPress={() => setCreateRoutineModalVisible(false)}>
                <Ionicons name="close" size={22} color="#ffffff" />
              </Pressable>
            </View>

            <Text style={[s.modalSubtitle, { marginTop: 12 }]}>ROUTINE NAME</Text>
            <TextInput
              style={s.modalInput}
              placeholder="e.g. Chest & Triceps Blitz"
              placeholderTextColor="rgba(235, 235, 245, 0.35)"
              value={customRoutineName}
              onChangeText={setCustomRoutineName}
            />

            <Text style={[s.modalSubtitle, { marginTop: 14 }]}>CHOOSE ICON</Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
              {iconOptions.map((iconName) => (
                <Pressable
                  key={iconName}
                  onPress={() => setCustomRoutineEmoji(iconName)}
                  style={[
                    s.emojiPill,
                    customRoutineEmoji === iconName && s.emojiPillActive,
                  ]}
                >
                  <Ionicons
                    name={iconName}
                    size={22}
                    color={customRoutineEmoji === iconName ? "#30d158" : "#ffffff"}
                  />
                </Pressable>
              ))}
            </View>

            <View style={[s.modalBtnRow, { marginTop: 24 }]}>
              <Pressable
                style={s.modalCancelBtn}
                onPress={() => setCreateRoutineModalVisible(false)}
              >
                <Text style={s.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[s.modalSaveBtn, { backgroundColor: "#30d158" }]}
                onPress={async () => {
                  if (!customRoutineName.trim()) {
                    Alert.alert("Routine Name", "Please enter a name for your routine.");
                    return;
                  }
                  const defaultEx = [OPENGYM_EXERCISES[0], OPENGYM_EXERCISES[1], OPENGYM_EXERCISES[2]];
                  const newRt: OpenGymRoutine = {
                    id: `custom_${Date.now()}`,
                    name: customRoutineName.trim(),
                    category: "Custom",
                    description: "User created custom routine",
                    color: "#30d158",
                    emoji: customRoutineEmoji,
                    targetMuscles: "Full Body",
                    exerciseIds: defaultEx.map((e) => e.id),
                    exercises: defaultEx,
                  };
                  await saveCustomRoutine(newRt);
                  setAllRoutinesList((prev) => [...prev, newRt]);
                  setCreateRoutineModalVisible(false);
                  setCustomRoutineName("");
                  Alert.alert("Routine Created", `"${newRt.name}" has been added to your routines.`);
                }}
              >
                <Text style={[s.modalSaveText, { color: "#000000", fontWeight: "700" }]}>Create Routine</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  // ── Add to Routine Selection Modal ──
  const renderPlanExerciseModal = () => {
    if (!exerciseToPlan) return null;

    return (
      <Modal visible={exerciseToPlan !== null} transparent animationType="slide">
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.rowBetween}>
              <Text style={s.modalTitle}>Add to Routine</Text>
              <Pressable onPress={() => setExerciseToPlan(null)}>
                <Ionicons name="close" size={22} color="#ffffff" />
              </Pressable>
            </View>

            <Text style={s.modalSubtitle}>
              Select a routine to add "{exerciseToPlan.name}":
            </Text>

            <ScrollView style={{ maxHeight: 280, marginTop: 12 }}>
              {activeSession && (
                <Pressable
                  style={[s.routineSelectItem, { borderColor: "#30d158", borderWidth: 1 }]}
                  onPress={async () => {
                    const up = await addExerciseToActiveSession(exerciseToPlan.id);
                    setActiveSession(up);
                    setExerciseToPlan(null);
                    Alert.alert("Added", `Added ${exerciseToPlan.name} to active workout session!`);
                  }}
                >
                  <Ionicons name="flash-outline" size={20} color="#30d158" />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[s.routineSelectTitle, { color: "#30d158" }]}>Current Active Workout</Text>
                    <Text style={s.routineSelectSub}>Add now & track sets live</Text>
                  </View>
                  <Ionicons name="add-circle" size={20} color="#30d158" />
                </Pressable>
              )}

              {allRoutinesList.map((rt) => (
                <Pressable
                  key={rt.id}
                  style={s.routineSelectItem}
                  onPress={async () => {
                    const curEx = getRoutineExercisesList(rt);
                    const curIds = rt.exerciseIds || curEx.map((e) => e.id);
                    const updatedRt: OpenGymRoutine = {
                      ...rt,
                      exerciseIds: [...curIds, exerciseToPlan.id],
                      exercises: [...curEx, exerciseToPlan],
                    };
                    await saveCustomRoutine(updatedRt);
                    setAllRoutinesList((prev) =>
                      prev.map((r) => (r.id === rt.id ? updatedRt : r))
                    );
                    setExerciseToPlan(null);
                    Alert.alert("Routine Updated", `Added ${exerciseToPlan.name} to ${rt.name}.`);
                  }}
                >
                  <Ionicons name={resolveRoutineIcon(rt.emoji)} size={20} color="#30d158" />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.routineSelectTitle}>{rt.name}</Text>
                    <Text style={s.routineSelectSub}>{getRoutineExerciseCount(rt)} exercises</Text>
                  </View>
                  <Ionicons name="add" size={20} color="#ffffff" />
                </Pressable>
              ))}
            </ScrollView>

            <Pressable
              style={[s.modalCancelBtn, { marginTop: 16 }]}
              onPress={() => setExerciseToPlan(null)}
            >
              <Text style={s.modalCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    );
  };

  // ── Main Screen Resolver ──────────────────────────────────────────────
  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />

      {subView === "muscles" && renderMusclesSubView()}
      {subView === "history" && renderHistorySubView()}
      {subView === "measurements" && renderMeasurementsSubView()}
      {subView === "settings" && renderSettingsSubView()}
      {subView === "routine-detail" && renderRoutineDetailSubView()}

      {subView === "none" && (
        <>
          {activeTab === "home" && renderHomeScreen()}
          {activeTab === "plan" && renderPlanScreen()}
          {activeTab === "workout" && renderWorkoutScreen()}
          {activeTab === "stats" && renderStatsScreen()}
          {activeTab === "exercise" && renderExerciseScreen()}
        </>
      )}

      {/* Floating Rest Timer */}
      {renderRestTimerBar()}

      {/* Bottom Tab Bar */}
      {renderBottomTabBar()}

      {/* Modals */}
      {renderCheckinModal()}
      {renderGoalModal()}
      {renderLogWeightModal()}
      {renderChooseWorkoutModal()}
      {renderAssignDayModal()}
      {renderFinishModal()}
      {renderDetailExerciseModal()}
      {renderAddExerciseModal()}
      {renderCreateRoutineModal()}
      {renderPlanExerciseModal()}
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════════
// EXACT OPENGYM DARK MIDNIGHT STYLESHEET
// ══════════════════════════════════════════════════════════════════════
const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000000",
  },
  fullScreenContainer: {
    flex: 1,
    backgroundColor: "#000000",
  },
  screenScroll: {
    flex: 1,
    backgroundColor: "#000000",
  },
  screenContent: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 36 : 48,
    paddingBottom: 24,
  },
  workoutScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },

  // ── Top Header Bar ──
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    gap: 6,
  },
  backBtnCircle: {
    justifyContent: "center",
    alignItems: "center",
  },
  backBtnLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#ffffff",
  },
  backBtnSmall: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#1c1c1e",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  exercisePickerItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2c2c2e",
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
  },
  exercisePickerItemIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(48, 209, 88, 0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  exercisePickerItemTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#ffffff",
  },
  exercisePickerItemSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  emojiPill: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#2c2c2e",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  emojiPillActive: {
    borderColor: "#30d158",
    backgroundColor: "rgba(48, 209, 88, 0.2)",
  },
  routineSelectItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2c2c2e",
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
  },
  routineSelectTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },
  routineSelectSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
    marginTop: 2,
    fontWeight: "400",
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#1c1c1e",
    justifyContent: "center",
    alignItems: "center",
  },

  // ── Common Card Style ──
  card: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardEyebrow: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(235, 235, 245, 0.5)",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  cardHeadRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  cardHeadLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cardHeadTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#ffffff",
  },
  cardSubLabel: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  cardHeadRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  // ── Week Strip ──
  weekHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  weekNavBtn: {
    padding: 4,
  },
  weekRangeText: {
    fontSize: 13,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.6)",
  },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  wday: {
    alignItems: "center",
    paddingVertical: 4,
    paddingHorizontal: 2,
    minWidth: 36,
  },
  wdaySelected: {},
  wdayLbl: {
    fontSize: 11,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.4)",
    marginBottom: 6,
  },
  wdayNumWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  wdayNum: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },
  wdayTodaySolidWrap: {
    backgroundColor: "#30d158",
  },
  wdayTodaySolidNum: {
    color: "#000000",
    fontWeight: "700",
  },
  wdayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 6,
    backgroundColor: "transparent",
  },
  wdayDotDone: {
    backgroundColor: "#30d158",
  },
  wdayDotPlan: {
    backgroundColor: "#ff9f0a",
  },

  // ── Today Inner Card ──
  todayInnerCard: {
    backgroundColor: "#222428",
    borderRadius: 10,
    padding: 12,
  },
  todayLeftRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  todayMoonBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#2c2c2e",
    justifyContent: "center",
    alignItems: "center",
  },
  todayEyebrow: {
    fontSize: 10,
    fontWeight: "700",
    color: "rgba(235, 235, 245, 0.45)",
    letterSpacing: 0.8,
  },
  todayMainTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#ffffff",
    marginTop: 1,
  },
  todayPlusBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#2c2c2e",
    justifyContent: "center",
    alignItems: "center",
  },
  chooseDiffBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(235, 235, 245, 0.1)",
  },
  chooseDiffText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
    fontWeight: "500",
  },

  // ── At The Gym Check-in Card (Blue QR) ──
  checkinCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  checkinLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  checkinIconBox: {
    width: 38,
    height: 38,
    borderRadius: 9,
    backgroundColor: "#0a84ff",
    justifyContent: "center",
    alignItems: "center",
  },
  checkinEyebrow: {
    fontSize: 11,
    color: "rgba(235, 235, 245, 0.5)",
    fontWeight: "500",
  },
  checkinTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#ffffff",
    marginTop: 1,
  },

  // ── Welcome! Starter Plan Card ──
  welcomeSubText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
    lineHeight: 18,
    marginBottom: 14,
  },
  loadStarterBtn: {
    backgroundColor: "#22c55e",
    borderRadius: 10,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  loadStarterBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#000000",
  },
  buildOwnPlanBtn: {
    backgroundColor: "transparent",
    paddingVertical: 10,
    alignItems: "center",
  },
  buildOwnPlanBtnText: {
    fontSize: 14,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.7)",
  },

  // ── Body Weight Card ──
  goalTextBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  goalTextBtnLabel: {
    fontSize: 13,
    color: "#ffd60a",
    fontWeight: "500",
  },
  logSmallPillBtn: {
    backgroundColor: "#163320",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  logSmallPillText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#30d158",
  },
  emptyBwBox: {
    paddingVertical: 16,
  },
  emptyBwText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.45)",
    lineHeight: 18,
  },
  bwFooterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(235, 235, 245, 0.08)",
  },
  bwGoalBottomBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  bwGoalBottomText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
  },
  bwAllLink: {
    paddingVertical: 4,
  },
  bwAllLinkText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
    fontWeight: "500",
  },
  weightRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    marginTop: 4,
  },
  bigWeightNumber: {
    fontSize: 32,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: -0.5,
  },
  weightUnitLabel: {
    fontSize: 16,
    color: "rgba(235, 235, 245, 0.5)",
    fontWeight: "500",
  },
  diffPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 6,
  },
  diffPillGreen: {
    backgroundColor: "rgba(48, 209, 88, 0.2)",
  },
  diffPillOrange: {
    backgroundColor: "rgba(255, 159, 10, 0.2)",
  },
  diffPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#30d158",
  },
  chartBox: {
    marginTop: 10,
    alignItems: "center",
  },

  // ── Streak Card ──
  streakLeftRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  streakTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#ffffff",
  },
  streakSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.45)",
    marginTop: 2,
  },

  // ── Plan Screen Styles ──
  segmentRow: {
    flexDirection: "row",
    backgroundColor: "#1c1c1e",
    borderRadius: 9,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 7,
  },
  segmentBtnActive: {
    backgroundColor: "#2c2c2e",
  },
  segmentBtnText: {
    fontSize: 14,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.5)",
  },
  segmentBtnTextActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  howTrainLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  howTrainIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "rgba(255, 159, 10, 0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  howTrainTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#ffffff",
  },
  howTrainToggle: {
    flexDirection: "row",
    backgroundColor: "#2c2c2e",
    borderRadius: 7,
    padding: 2,
  },
  howTrainToggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  howTrainToggleBtnActive: {
    backgroundColor: "#3a3a3c",
  },
  howTrainToggleText: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.5)",
  },
  howTrainToggleTextActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  sectionFooterNote: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.45)",
    marginHorizontal: 16,
    marginBottom: 14,
    marginTop: -4,
  },
  planNoticeCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  planNoticeRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  planNoticeTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#ffffff",
  },
  planNoticeSub: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.55)",
    marginTop: 2,
  },
  tintedLoadBtn: {
    backgroundColor: "#163320",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  tintedLoadBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#30d158",
  },
  plainNewRoutineBtn: {
    backgroundColor: "rgba(235, 235, 245, 0.08)",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  plainNewRoutineBtnText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#ffffff",
  },
  secHeaderLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "rgba(235, 235, 245, 0.5)",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 6,
  },
  planDaysListCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    overflow: "hidden",
  },
  planDayItemRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  planDayBorderTop: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(84, 84, 88, 0.35)",
  },
  planDayNameText: {
    fontSize: 15,
    fontWeight: "600",
    color: "rgba(235, 235, 245, 0.5)",
    width: 32,
  },
  planDayNameToday: {
    color: "#30d158",
  },
  planDayIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: "#2c2c2e",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 8,
    marginRight: 12,
  },
  planDayIconWrapRoutine: {
    backgroundColor: "#163320",
  },
  planDayContent: {
    flex: 1,
  },
  planDayTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#ffffff",
  },
  planDaySub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.45)",
    marginTop: 2,
  },
  planBottomFootnote: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.45)",
    textAlign: "center",
    marginTop: 14,
  },

  // ── Routines List in Plan ──
  routineItemCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  routineItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  routineItemEmoji: {
    fontSize: 22,
  },
  routineItemName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },
  routineItemSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.45)",
    marginTop: 2,
  },
  smallStartBtn: {
    backgroundColor: "#30d158",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  smallStartBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#000000",
  },
  createRoutineOutlineBtn: {
    borderWidth: 1,
    borderColor: "#30d158",
    borderStyle: "dashed",
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  createRoutineOutlineText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#30d158",
  },

  // ── Start Chooser (Screenshot 3) ──
  freestyleCardBtn: {
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  freestyleCardText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#30d158",
  },
  buildPlanFirstBtn: {
    backgroundColor: "#22c55e",
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 10,
  },
  buildPlanFirstText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#000000",
  },
  routineName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
  },
  routineSub: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.55)",
    marginTop: 2,
  },
  primaryActionBtn: {
    backgroundColor: "#30d158",
    borderRadius: 10,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  primaryActionBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#000000",
  },

  // ── Active Workout Screen ──
  workoutStickyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 36 : 48,
    paddingBottom: 12,
    backgroundColor: "#000000",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(84, 84, 88, 0.35)",
  },
  workoutHeaderCenter: {
    flex: 1,
    alignItems: "center",
  },
  workoutTitleInput: {
    fontSize: 16,
    fontWeight: "700",
    color: "#ffffff",
    textAlign: "center",
  },
  workoutLiveTimer: {
    fontSize: 13,
    fontWeight: "600",
    color: "#30d158",
    marginTop: 2,
  },
  finishWorkoutBtn: {
    backgroundColor: "#30d158",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  finishWorkoutBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#000000",
  },
  exerciseWorkoutCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  exCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  exCardTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#ffffff",
  },
  exCardSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  exCardMenuBtn: {
    padding: 6,
  },
  setTableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(84, 84, 88, 0.3)",
  },
  setTh: {
    fontSize: 11,
    fontWeight: "700",
    color: "rgba(235, 235, 245, 0.4)",
  },
  setTableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
  },
  setTableRowDone: {
    opacity: 0.65,
  },
  setColNumber: {
    width: 44,
  },
  setNumText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#ffffff",
  },
  setNumTextDone: {
    color: "#30d158",
  },
  setPrevText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.45)",
  },
  setInput: {
    backgroundColor: "#2c2c2e",
    color: "#ffffff",
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  setInputDone: {
    backgroundColor: "#1c1c1e",
    color: "#30d158",
  },
  setCheckBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: "#2c2c2e",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 8,
  },
  setCheckBtnDone: {
    backgroundColor: "#30d158",
  },
  addSetRowBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    marginTop: 6,
    backgroundColor: "rgba(48, 209, 88, 0.1)",
    borderRadius: 8,
  },
  addSetRowText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#30d158",
  },
  addExerciseWorkoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    paddingVertical: 14,
    marginBottom: 12,
  },
  addExerciseWorkoutText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#30d158",
  },
  discardWorkoutBtn: {
    paddingVertical: 12,
    alignItems: "center",
  },
  discardWorkoutText: {
    fontSize: 14,
    color: "#ff453a",
    fontWeight: "500",
  },

  // ── Stats Screen Styles (Screenshot 4) ──
  kpiGrid2x2: {
    gap: 10,
    marginBottom: 12,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
  },
  kpiTile: {
    flex: 1,
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    padding: 14,
  },
  kpiTileLabel: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
    fontWeight: "500",
  },
  kpiTileValue: {
    fontSize: 28,
    fontWeight: "700",
    color: "#ffffff",
    marginTop: 4,
    letterSpacing: -0.5,
  },
  heatmapToggleRow: {
    flexDirection: "row",
    backgroundColor: "#2c2c2e",
    borderRadius: 7,
    padding: 2,
  },
  heatmapToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 5,
  },
  heatmapToggleBtnActive: {
    backgroundColor: "#3a3a3c",
  },
  heatmapToggleText: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.5)",
  },
  heatmapToggleTextActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  monthLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  monthLabelText: {
    fontSize: 11,
    color: "rgba(235, 235, 245, 0.4)",
    fontWeight: "500",
  },
  heatmapGridContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
  },
  heatmapCol: {
    gap: 3,
  },
  heatmapCell: {
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor: "#2c2c2e",
  },
  heatmapCellTodayOutline: {
    borderWidth: 1.5,
    borderColor: "#30d158",
    backgroundColor: "rgba(48, 209, 88, 0.2)",
  },
  greenPillOpenBtn: {
    backgroundColor: "#163320",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  greenPillOpenText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#30d158",
  },
  rangeSegmentRow: {
    flexDirection: "row",
    backgroundColor: "#2c2c2e",
    borderRadius: 8,
    padding: 2,
    marginTop: 6,
  },
  rangeBtn: {
    flex: 1,
    paddingVertical: 6,
    alignItems: "center",
    borderRadius: 6,
  },
  rangeBtnActive: {
    backgroundColor: "#3a3a3c",
  },
  rangeBtnText: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.5)",
  },
  rangeBtnTextActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  emptyStatsChartBox: {
    paddingVertical: 24,
    alignItems: "center",
  },
  emptyStatsChartText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.4)",
  },
  exercisePickerRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2c2c2e",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
    gap: 8,
  },
  exercisePickerText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    color: "#ffffff",
  },

  // ── Exercises Screen Styles (Screenshot 5) ──
  byMusclePillBtn: {
    backgroundColor: "#163320",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  byMusclePillText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#30d158",
  },
  libSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  libSearchBar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1c1c1e",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  libSearchInput: {
    flex: 1,
    fontSize: 14,
    color: "#ffffff",
  },
  gridToggleBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#1c1c1e",
    justifyContent: "center",
    alignItems: "center",
  },
  chipsRowScroll: {
    paddingHorizontal: 16,
    gap: 6,
  },
  libChip: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  libChipActive: {
    backgroundColor: "#2c2c2e",
    borderWidth: 1,
    borderColor: "rgba(235, 235, 245, 0.2)",
  },
  libChipText: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.6)",
  },
  libChipTextActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  createCustomExCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  createExIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#2c2c2e",
    justifyContent: "center",
    alignItems: "center",
  },
  createExTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },
  createExSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.45)",
    marginTop: 2,
    lineHeight: 16,
  },
  exerciseItemCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  exerciseThumbnailBox: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center",
  },
  exerciseItemContent: {
    flex: 1,
    marginLeft: 12,
  },
  exerciseItemName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },
  exerciseItemSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  addPlanBtn: {
    backgroundColor: "#163320",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addPlanBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#30d158",
  },

  // ── Bottom Tab Bar (#tabbar) ──
  tabBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: "#000000",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(84, 84, 88, 0.35)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingBottom: Platform.OS === "android" ? 8 : 18,
    paddingTop: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.45)",
    marginTop: 3,
  },
  tabLabelActive: {
    color: "#30d158",
    fontWeight: "600",
  },
  startTabBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    top: -12,
  },
  startCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#30d158",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#30d158",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 8,
  },
  startCircleActive: {
    backgroundColor: "#ff9f0a",
  },
  startLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(235, 235, 245, 0.6)",
    marginTop: 4,
  },
  startLabelActive: {
    color: "#ff9f0a",
  },

  // ── Floating Rest Timer Bar ──
  restTimerContainer: {
    position: "absolute",
    bottom: 84,
    left: 16,
    right: 16,
  },
  restTimerCard: {
    backgroundColor: "#2c2c2e",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 10,
  },
  restTimerProgressTrack: {
    height: 3,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderRadius: 1.5,
    marginBottom: 8,
    overflow: "hidden",
  },
  restTimerProgressBar: {
    height: "100%",
    backgroundColor: "#30d158",
  },
  restTimerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  restTimerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  restTimerTime: {
    fontSize: 17,
    fontWeight: "700",
    color: "#ffffff",
  },
  restTimerLabel: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
  },
  restTimerControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  restAdjustBtn: {
    backgroundColor: "#3a3a3c",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  restAdjustText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#ffffff",
  },
  restSkipBtn: {
    backgroundColor: "rgba(255, 69, 58, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  restSkipText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#ff453a",
  },

  // ── Modals & Sheets ──
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalBox: {
    backgroundColor: "#1c1c1e",
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 340,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  checkinModalBox: {
    backgroundColor: "#1c1c1e",
    borderRadius: 16,
    padding: 24,
    width: "100%",
    maxWidth: 320,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  qrMockBox: {
    marginVertical: 18,
    borderRadius: 12,
    overflow: "hidden",
  },
  qrMemberCode: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: 2,
    marginBottom: 4,
  },
  qrSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    textAlign: "center",
    marginBottom: 16,
    lineHeight: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
  },
  modalSub: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
    marginTop: 4,
    marginBottom: 14,
  },
  modalInput: {
    backgroundColor: "#2c2c2e",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: "#ffffff",
    marginBottom: 16,
  },
  modalBtnRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  modalCancelText: {
    fontSize: 14,
    color: "rgba(235, 235, 245, 0.6)",
    fontWeight: "500",
  },
  modalSaveBtn: {
    backgroundColor: "#30d158",
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
  },
  modalSaveText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#000000",
  },
  finishModalBox: {
    backgroundColor: "#1c1c1e",
    borderRadius: 20,
    padding: 24,
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
  },
  finishModalEmoji: {
    fontSize: 48,
    marginBottom: 8,
  },
  finishModalTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#ffffff",
  },
  finishModalSub: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
    textAlign: "center",
    marginTop: 4,
    marginBottom: 16,
  },
  finishStatRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    width: "100%",
    backgroundColor: "#2c2c2e",
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 16,
  },
  finishStatBox: {
    alignItems: "center",
  },
  finishStatVal: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
  },
  finishStatLbl: {
    fontSize: 11,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  finishNotesInput: {
    width: "100%",
    backgroundColor: "#2c2c2e",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: "#ffffff",
    height: 70,
    marginBottom: 16,
    textAlignVertical: "top",
  },
  detailModalBox: {
    backgroundColor: "#1c1c1e",
    borderRadius: 20,
    padding: 20,
    width: "100%",
    maxWidth: 380,
  },
  detailModalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#ffffff",
  },
  detailModalSub: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
    marginTop: 4,
  },
  instructionsHeader: {
    fontSize: 11,
    fontWeight: "700",
    color: "rgba(235, 235, 245, 0.4)",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  instructionRow: {
    flexDirection: "row",
    marginBottom: 8,
  },
  instructionNumber: {
    width: 22,
    fontSize: 13,
    fontWeight: "700",
    color: "#30d158",
  },
  instructionText: {
    flex: 1,
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.8)",
    lineHeight: 18,
  },
  emptyNoticeBox: {
    padding: 20,
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    alignItems: "center",
  },
  emptyNoticeText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.5)",
    textAlign: "center",
    lineHeight: 18,
  },
  measurementInput: {
    backgroundColor: "#2c2c2e",
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 14,
    color: "#ffffff",
    width: 90,
    textAlign: "right",
  },
  muscleProgressBarBg: {
    height: 6,
    backgroundColor: "#2c2c2e",
    borderRadius: 3,
    marginTop: 8,
    overflow: "hidden",
  },
  muscleProgressBarFill: {
    height: "100%",
    borderRadius: 3,
  },
  toggleTrack: {
    width: 48,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#3a3a3c",
    padding: 2,
    justifyContent: "center",
  },
  toggleTrackActive: {
    backgroundColor: "#30d158",
  },
  toggleThumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#ffffff",
  },
  toggleThumbActive: {
    alignSelf: "flex-end",
  },
  modalCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 20,
    padding: 20,
    width: "100%",
    maxWidth: 380,
  },
  modalSubtitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "rgba(235, 235, 245, 0.6)",
    letterSpacing: 0.5,
    marginTop: 10,
    marginBottom: 6,
  },
  searchBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2c2c2e",
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#ffffff",
    paddingVertical: 0,
  },
});
