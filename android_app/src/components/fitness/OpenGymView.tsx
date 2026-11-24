import React, { useState, useEffect, useMemo } from "react";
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
import Svg, { Path, Rect, Circle, Defs, LinearGradient as SvgGradient, Stop } from "react-native-svg";
import {
  OpenGymExercise,
  OpenGymSession,
  OpenGymRoutine,
  OpenGymBodyweightEntry,
  OPENGYM_EXERCISES,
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
} from "@/services/openGymService";

const { width: SW } = Dimensions.get("window");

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
  const [selectedEquipment, setSelectedEquipment] = useState<string>("all");
  const [detailExercise, setDetailExercise] = useState<OpenGymExercise | null>(null);
  const [addExerciseModalVisible, setAddExerciseModalVisible] = useState(false);

  // Routine Planner state
  const [planSegment, setPlanSegment] = useState<"schedule" | "routines">("schedule");
  const [allRoutinesList, setAllRoutinesList] = useState<OpenGymRoutine[]>(OPENGYM_ROUTINES);
  const [selectedRoutineDetail, setSelectedRoutineDetail] = useState<OpenGymRoutine | null>(null);
  const [createRoutineModalVisible, setCreateRoutineModalVisible] = useState(false);
  const [newRoutineName, setNewRoutineName] = useState("");
  const [weeklySchedule, setWeeklySchedule] = useState<{ [day: number]: string }>(OPENGYM_WEEKLY_SCHEDULE);

  // Stats & Measurements state
  const [statsMetric, setStatsMetric] = useState<"volume" | "time">("volume");
  const [muscleRecovery, setMuscleRecovery] = useState<MuscleRecoveryItem[]>([]);
  const [completedSessions, setCompletedSessions] = useState<OpenGymSession[]>([]);
  const [bodyweightList, setBodyweightList] = useState<OpenGymBodyweightEntry[]>([]);
  const [weightModalVisible, setWeightModalVisible] = useState(false);
  const [newWeightInput, setNewWeightInput] = useState("");

  // Muscle Map State
  const [selectedMuscleFilter, setSelectedMuscleFilter] = useState<string | null>(null);

  // Finish Workout modal
  const [finishModalVisible, setFinishModalVisible] = useState(false);
  const [workoutNotes, setWorkoutNotes] = useState("");

  // Settings
  const [unit, setUnit] = useState<"kg" | "lbs">("kg");
  const [defaultRestDuration, setDefaultRestDuration] = useState(90);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);

  // ── Initial Data Loading ──────────────────────────────────────────────
  const loadData = async () => {
    try {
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
      setBodyweightList(bw);

      const rList = await getAllRoutines();
      setAllRoutinesList(rList);
    } catch (e) {
      console.warn("Failed to load OpenGym data:", e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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
    const session = await startOpenGymSession(routine);
    setActiveSession(session);
    setSessionDurationSec(0);
    setWorkoutTitleEdit(session.routineName);
    setActiveTab("workout");
    setSubView("none");
  };

  const handleToggleSetComplete = async (exerciseIndex: number, setIndex: number) => {
    if (!activeSession) return;
    const currentSet = activeSession.exercises[exerciseIndex].sets[setIndex];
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

  const handleCancelWorkout = async () => {
    Alert.alert("Discard Workout?", "The sets you logged in this session will be lost.", [
      { text: "Keep Going", style: "cancel" },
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
    await finishActiveSession(workoutNotes);
    setActiveSession(null);
    setRestTimerSeconds(null);
    setFinishModalVisible(false);
    setWorkoutNotes("");
    await loadData();
    setActiveTab("stats");
  };

  // ── Week Strip Calculation (Exact OpenGym .wday) ──────────────────────
  const weekDays = useMemo(() => {
    const today = new Date();
    const currDay = today.getDay();
    const mondayOffset = currDay === 0 ? -6 : 1 - currDay;

    const days = [];
    const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + mondayOffset + weekOffset * 7 + i);
      const isToday =
        weekOffset === 0 &&
        d.getDate() === today.getDate() &&
        d.getMonth() === today.getMonth();

      const dateStr = d.toISOString().split("T")[0];
      const hasCompleted = completedSessions.some((s) => {
        const sDate = new Date(s.startTime).toISOString().split("T")[0];
        return sDate === dateStr;
      });

      const scheduledRoutineId = weeklySchedule[i];
      const hasPlan = Boolean(scheduledRoutineId);

      days.push({
        index: i,
        dayName: DAY_NAMES[i],
        dayNum: d.getDate(),
        isToday,
        hasCompleted,
        hasPlan,
        fullDate: d,
        scheduledRoutineId,
      });
    }
    return days;
  }, [weekOffset, completedSessions, weeklySchedule]);

  const todayScheduleItem = weekDays.find((d) => d.isToday) || weekDays[selectedDayIndex];
  const todayRoutine = allRoutinesList.find((r) => r.id === todayScheduleItem?.scheduledRoutineId);

  // ── Bodyweight Metrics ────────────────────────────────────────────────
  const latestWeight = bodyweightList.length > 0 ? bodyweightList[bodyweightList.length - 1] : null;
  const prevWeight = bodyweightList.length > 1 ? bodyweightList[bodyweightList.length - 2] : null;
  const weightDiff =
    latestWeight && prevWeight
      ? Math.round((latestWeight.weightKg - prevWeight.weightKg) * 10) / 10
      : null;

  const handleSaveWeight = async () => {
    const val = parseFloat(newWeightInput);
    if (!val || val <= 0) {
      Alert.alert("Invalid Weight", "Please enter a valid weight in kg.");
      return;
    }
    await logBodyweight(val);
    setNewWeightInput("");
    setWeightModalVisible(false);
    await loadData();
  };

  // ── Filtered Exercises ────────────────────────────────────────────────
  const filteredExercises = useMemo(() => {
    return OPENGYM_EXERCISES.filter((ex) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        ex.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ex.target.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesBodyPart = selectedBodyPart === "all" || ex.bodyPart === selectedBodyPart;
      const matchesEquip =
        selectedEquipment === "all" ||
        ex.equipment.toLowerCase().includes(selectedEquipment.toLowerCase());
      const matchesMuscleFilter =
        !selectedMuscleFilter ||
        ex.target.toLowerCase().includes(selectedMuscleFilter.toLowerCase()) ||
        ex.secondaryMuscles.some((m) => m.toLowerCase().includes(selectedMuscleFilter.toLowerCase()));
      return matchesSearch && matchesBodyPart && matchesEquip && matchesMuscleFilter;
    });
  }, [searchQuery, selectedBodyPart, selectedEquipment, selectedMuscleFilter]);

  // ── Render Bottom Tab Bar (#tabbar) ───────────────────────────────────
  const renderBottomTabBar = () => {
    const isLive = activeSession !== null;
    return (
      <View style={s.tabBar}>
        {/* Home */}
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

        {/* Plan */}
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

        {/* Center Floating Start Button */}
        <Pressable
          style={s.startTabBtn}
          onPress={() => {
            setActiveTab("workout");
            setSubView("none");
          }}
        >
          <View style={[s.startCircle, isLive && s.startCircleActive]}>
            {isLive ? (
              <Ionicons name="timer" size={24} color="#000000" />
            ) : (
              <Ionicons name="play" size={24} color="#000000" />
            )}
          </View>
          <Text style={[s.startLabel, isLive && s.startLabelActive]}>
            {isLive ? formatStopwatch(sessionDurationSec) : "Start"}
          </Text>
        </Pressable>

        {/* Stats */}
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

        {/* Exercises */}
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

  // ── Floating Rest Timer Bar ───────────────────────────────────────────
  const renderRestTimerBar = () => {
    if (restTimerSeconds === null) return null;
    const progress = Math.max(0, Math.min(1, restTimerSeconds / (restTimerTotal || 90)));
    return (
      <View style={s.floatingRestBar}>
        <View style={s.restBarLeft}>
          <View style={s.restIconCircle}>
            <Ionicons name="timer" size={16} color="#ff9f0a" />
          </View>
          <View style={{ marginLeft: 10 }}>
            <Text style={s.restBarTitle}>REST TIMER</Text>
            <Text style={s.restBarTime}>{formatStopwatch(restTimerSeconds)}</Text>
          </View>
        </View>

        <View style={s.restBarRight}>
          <Pressable style={s.restActionBtn} onPress={() => setRestTimerSeconds((p) => (p || 0) + 15)}>
            <Text style={s.restActionText}>+15s</Text>
          </Pressable>
          <Pressable style={s.restActionBtn} onPress={() => setRestTimerPaused((p) => !p)}>
            <Ionicons name={restTimerPaused ? "play" : "pause"} size={14} color="#ffffff" />
          </Pressable>
          <Pressable
            style={[s.restActionBtn, { backgroundColor: "rgba(255,69,58,0.2)" }]}
            onPress={() => setRestTimerSeconds(null)}
          >
            <Ionicons name="close" size={16} color="#ff453a" />
          </Pressable>
        </View>

        <View style={[s.restBarProgress, { width: (progress * 100) + "%" }]} />
      </View>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // TAB 1: HOME SCREEN (Exact OpenGym Ck)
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
        {/* Top Header */}
        <View style={s.header}>
          <View>
            <Text style={s.headerTitle}>openGym</Text>
            <Text style={s.headerSubtitle}>{formattedDate}</Text>
          </View>
          <Pressable style={s.iconBtn} onPress={() => setSubView("settings")}>
            <Ionicons name="settings-outline" size={22} color="#ffffff" />
          </Pressable>
        </View>

        {/* Week Strip (.wday) */}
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
                  <Text style={s.wdayLbl}>{d.dayName}</Text>
                  <View style={[s.wdayNumWrap, d.isToday && s.wdayTodayWrap]}>
                    <Text style={[s.wdayNum, d.isToday && s.wdayTodayNum]}>{d.dayNum}</Text>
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
        </View>

        {/* Active Workout Banner (if in progress) */}
        {activeSession && (
          <Pressable style={s.activeWorkoutCard} onPress={() => setActiveTab("workout")}>
            <View style={s.activeWorkoutTop}>
              <View style={s.activePulseDot} />
              <Text style={s.activeWorkoutEyebrow}>WORKOUT IN PROGRESS</Text>
              <Text style={s.activeWorkoutTimer}>{formatStopwatch(sessionDurationSec)}</Text>
            </View>
            <Text style={s.activeWorkoutName}>{activeSession.routineName}</Text>
            <Text style={s.activeWorkoutSub}>
              {activeSession.exercises.reduce((acc, e) => acc + e.sets.filter((st) => st.completed).length, 0)} sets completed · Tap to resume
            </Text>
            <View style={s.resumeBtn}>
              <Ionicons name="play" size={16} color="#000000" />
              <Text style={s.resumeBtnText}>Resume Workout</Text>
            </View>
          </Pressable>
        )}

        {/* Today's Target Routine Card */}
        {!activeSession && (
          <View style={s.card}>
            <Text style={s.cardEyebrow}>TODAY'S WORKOUT</Text>
            {todayRoutine ? (
              <View>
                <View style={s.routineCardHeader}>
                  <Text style={s.routineEmoji}>{todayRoutine.emoji || "🏋️"}</Text>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.routineName}>{todayRoutine.name}</Text>
                    <Text style={s.routineSub}>
                      {todayRoutine.exercises.length} exercises · {todayRoutine.targetMuscles.join(", ")}
                    </Text>
                  </View>
                </View>
                <Pressable
                  style={s.primaryActionBtn}
                  onPress={() => handleStartWorkout(todayRoutine)}
                >
                  <Ionicons name="play" size={18} color="#000000" />
                  <Text style={s.primaryActionBtnText}>Start Workout</Text>
                </Pressable>
              </View>
            ) : (
              <View style={s.restDayWrap}>
                <Ionicons name="moon-outline" size={32} color="#30d158" />
                <Text style={s.restDayTitle}>Rest Day</Text>
                <Text style={s.restDaySub}>Recovery is essential for muscle hypertrophy and strength adaptation.</Text>
                <Pressable
                  style={[s.primaryActionBtn, { backgroundColor: "#1c1c1e", borderWidth: 1, borderColor: "#30d158" }]}
                  onPress={() => handleStartWorkout()}
                >
                  <Ionicons name="add" size={18} color="#30d158" />
                  <Text style={[s.primaryActionBtnText, { color: "#30d158" }]}>Start Empty Workout</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {/* Bodyweight Tracker Card */}
        <View style={s.card}>
          <View style={s.rowBetween}>
            <View>
              <Text style={s.cardEyebrow}>BODYWEIGHT</Text>
              <View style={s.weightRow}>
                <Text style={s.bigWeightNumber}>
                  {latestWeight ? latestWeight.weightKg : "–"}
                </Text>
                <Text style={s.weightUnitLabel}>{unit}</Text>
                {weightDiff !== null && (
                  <View style={[s.diffPill, weightDiff < 0 ? s.diffPillGreen : s.diffPillOrange]}>
                    <Text style={s.diffPillText}>
                      {(weightDiff > 0 ? "+" + weightDiff : "" + weightDiff) + " " + unit}
                    </Text>
                  </View>
                )}
              </View>
            </View>
            <Pressable style={s.tintedSmallBtn} onPress={() => setWeightModalVisible(true)}>
              <Ionicons name="add" size={16} color="#30d158" />
              <Text style={s.tintedSmallBtnText}>Log</Text>
            </Pressable>
          </View>

          {/* SVG Trend Sparkline */}
          <View style={s.chartBox}>
            {bodyweightList.length > 1 ? (
              <Svg width={SW - 64} height={90} viewBox="0 0 300 90">
                <Defs>
                  <SvgGradient id="weightGrad" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#30d158" stopOpacity="0.35" />
                    <Stop offset="1" stopColor="#30d158" stopOpacity="0.0" />
                  </SvgGradient>
                </Defs>
                {(() => {
                  const points = bodyweightList.slice(-14);
                  const minW = Math.min(...points.map((p) => p.weightKg)) - 1;
                  const maxW = Math.max(...points.map((p) => p.weightKg)) + 1;
                  const range = maxW - minW || 1;

                  const coords = points.map((p, i) => {
                    const x = (i / (points.length - 1)) * 280 + 10;
                    const y = 80 - ((p.weightKg - minW) / range) * 65;
                    return { x, y };
                  });

                  let pathD = "M " + coords[0].x + " " + coords[0].y;
                  for (let i = 1; i < coords.length; i++) {
                    pathD += " L " + coords[i].x + " " + coords[i].y;
                  }
                  const areaD = pathD + " L " + coords[coords.length - 1].x + " 85 L " + coords[0].x + " 85 Z";

                  return (
                    <>
                      <Path d={areaD} fill="url(#weightGrad)" />
                      <Path d={pathD} fill="none" stroke="#30d158" strokeWidth="2.5" />
                      {coords.map((c, idx) => (
                        <Circle key={idx} cx={c.x} cy={c.y} r="3" fill="#30d158" />
                      ))}
                    </>
                  );
                })()}
              </Svg>
            ) : (
              <View style={s.emptyChartWrap}>
                <Text style={s.emptyChartText}>Log 2+ weight entries to see progress curve</Text>
              </View>
            )}
          </View>
        </View>

        {/* Recent Workouts */}
        <View style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.cardEyebrow}>RECENT WORKOUTS</Text>
            <Pressable onPress={() => setSubView("history")}>
              <Text style={s.linkText}>{"All " + completedSessions.length + " ›"}</Text>
            </Pressable>
          </View>

          {completedSessions.length > 0 ? (
            <View style={s.recentList}>
              {completedSessions.slice(-3).reverse().map((cs) => {
                const durMin = Math.round(cs.durationSeconds / 60);
                const dateStr = new Date(cs.startTime).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                });
                return (
                  <View key={cs.id} style={s.recentItem}>
                    <View style={s.recentItemLeft}>
                      <Ionicons name="barbell" size={20} color="#30d158" />
                      <View style={{ marginLeft: 12 }}>
                        <Text style={s.recentItemTitle}>{cs.routineName}</Text>
                        <Text style={s.recentItemSub}>
                          {dateStr + " · " + durMin + " min · " + cs.totalVolumeKg + " " + unit}
                        </Text>
                      </View>
                    </View>
                    <View style={s.recentItemSetsBadge}>
                      <Text style={s.recentItemSetsText}>
                        {cs.exercises.reduce((sum, e) => sum + e.sets.length, 0) + " sets"}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={s.emptyRecentWrap}>
              <Text style={s.emptyRecentText}>No past workouts logged yet. Finish your first workout to see history.</Text>
            </View>
          )}
        </View>

        {/* Muscle Recovery Shortcut */}
        <Pressable style={s.card} onPress={() => setSubView("muscles")}>
          <View style={s.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={s.cardEyebrow}>MUSCLE RECOVERY</Text>
              <Text style={s.recoveryTitle}>Interactive Body Map</Text>
              <Text style={s.recoverySub}>Tap to view front & back anatomical fatigue map</Text>
            </View>
            <View style={s.iconCircleGreen}>
              <Ionicons name="body" size={22} color="#30d158" />
            </View>
          </View>
        </Pressable>

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // TAB 2: PLAN SCREEN (Exact OpenGym uj)
  // ══════════════════════════════════════════════════════════════════════
  const renderPlanScreen = () => {
    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={s.headerTitle}>Plan</Text>
            <Text style={s.headerSubtitle}>
              {planSegment === "schedule" ? "Your weekly routine" : "Routine templates catalogue"}
            </Text>
          </View>
          <Pressable style={s.iconBtn} onPress={() => setCreateRoutineModalVisible(true)}>
            <Ionicons name="add" size={24} color="#30d158" />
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
            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((dayName, idx) => {
              const routineId = weeklySchedule[idx];
              const routine = allRoutinesList.find((r) => r.id === routineId);
              return (
                <View key={dayName} style={s.scheduleCard}>
                  <View style={s.scheduleDayRow}>
                    <Text style={s.scheduleDayName}>{dayName}</Text>
                    {routine ? (
                      <Pressable
                        style={s.routinePill}
                        onPress={() => {
                          setSelectedRoutineDetail(routine);
                          setSubView("routine-detail");
                        }}
                      >
                        <Text style={s.routinePillEmoji}>{routine.emoji || "🏋️"}</Text>
                        <Text style={s.routinePillText}>{routine.name}</Text>
                      </Pressable>
                    ) : (
                      <View style={s.restDayPill}>
                        <Text style={s.restDayPillText}>Rest Day</Text>
                      </View>
                    )}
                  </View>

                  {routine && (
                    <View style={s.scheduleDetailRow}>
                      <Text style={s.scheduleMusclesText}>
                        {routine.exercises.length + " exercises · " + routine.targetMuscles.join(", ")}
                      </Text>
                      <Pressable
                        style={s.smallStartBtn}
                        onPress={() => handleStartWorkout(routine)}
                      >
                        <Ionicons name="play" size={13} color="#000000" />
                        <Text style={s.smallStartBtnText}>Start</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* Routines Sub-View */}
        {planSegment === "routines" && (
          <View style={{ marginTop: 14 }}>
            {allRoutinesList.map((rt) => (
              <Pressable
                key={rt.id}
                style={s.routineItemCard}
                onPress={() => {
                  setSelectedRoutineDetail(rt);
                  setSubView("routine-detail");
                }}
              >
                <View style={s.routineItemLeft}>
                  <Text style={s.routineItemEmoji}>{rt.emoji || "🏋️"}</Text>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.routineItemName}>{rt.name}</Text>
                    <Text style={s.routineItemSub}>
                      {rt.exercises.length + " exercises · " + rt.targetMuscles.join(", ")}
                    </Text>
                  </View>
                </View>
                <Pressable style={s.smallStartBtn} onPress={() => handleStartWorkout(rt)}>
                  <Ionicons name="play" size={13} color="#000000" />
                  <Text style={s.smallStartBtnText}>Start</Text>
                </Pressable>
              </Pressable>
            ))}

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
  // TAB 3: WORKOUT SCREEN (Exact OpenGym BM / zM / CM)
  // ══════════════════════════════════════════════════════════════════════
  const renderWorkoutScreen = () => {
    // Case 1: Active Workout Session Running (zM)
    if (activeSession) {
      return (
        <View style={s.fullScreenContainer}>
          {/* Sticky Workout Top Header (.whdr.stick) */}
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
            {activeSession.exercises.map((ex, exIdx) => {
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

    // Case 2: No active workout -> Launchpad (CM)
    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <View>
            <Text style={s.headerTitle}>Start Workout</Text>
            <Text style={s.headerSubtitle}>Quick launch an empty workout or routine template</Text>
          </View>
        </View>

        {/* Start Empty Workout Card */}
        <Pressable style={s.card} onPress={() => handleStartWorkout()}>
          <View style={s.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={s.cardEyebrow}>QUICK START</Text>
              <Text style={s.routineName}>Empty Workout</Text>
              <Text style={s.routineSub}>Log freestyle sets without following a preset routine.</Text>
            </View>
            <View style={s.startIconCircle}>
              <Ionicons name="flash" size={22} color="#000000" />
            </View>
          </View>
        </Pressable>

        {/* Routines Template Launchpad */}
        <Text style={[s.sectionHeaderTitle, { marginTop: 10, marginBottom: 12 }]}>ROUTINES</Text>
        {allRoutinesList.map((rt) => (
          <Pressable key={rt.id} style={s.routineItemCard} onPress={() => handleStartWorkout(rt)}>
            <View style={s.routineItemLeft}>
              <Text style={s.routineItemEmoji}>{rt.emoji || "🏋️"}</Text>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.routineItemName}>{rt.name}</Text>
                <Text style={s.routineItemSub}>
                  {rt.exercises.length + " exercises · " + rt.targetMuscles.join(", ")}
                </Text>
              </View>
            </View>
            <View style={s.smallStartBtn}>
              <Ionicons name="play" size={13} color="#000000" />
              <Text style={s.smallStartBtnText}>Start</Text>
            </View>
          </Pressable>
        ))}

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // TAB 4: STATS SCREEN (Exact OpenGym cP / UM)
  // ══════════════════════════════════════════════════════════════════════
  const renderStatsScreen = () => {
    const totalVolume = completedSessions.reduce((acc, s) => acc + (s.totalVolumeKg || 0), 0);
    const totalMins = Math.round(
      completedSessions.reduce((acc, s) => acc + (s.durationSeconds || 0), 0) / 60
    );

    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <View>
            <Text style={s.headerTitle}>Stats</Text>
            <Text style={s.headerSubtitle}>Analytics, activity heatmap & recovery breakdown</Text>
          </View>
          <Pressable style={s.iconBtn} onPress={() => setSubView("measurements")}>
            <Ionicons name="body-outline" size={22} color="#ffffff" />
          </Pressable>
        </View>

        {/* 4 Summary Metric Tiles */}
        <View style={s.metricGrid}>
          <View style={s.metricTile}>
            <Text style={s.metricTileValue}>{completedSessions.length}</Text>
            <Text style={s.metricTileLabel}>Workouts</Text>
          </View>
          <View style={s.metricTile}>
            <Text style={[s.metricTileValue, { color: "#ff9f0a" }]}>
              {completedSessions.length > 0 ? "3" : "0"}
            </Text>
            <Text style={s.metricTileLabel}>Week Streak</Text>
          </View>
          <View style={s.metricTile}>
            <Text style={s.metricTileValue}>{totalVolume}</Text>
            <Text style={s.metricTileLabel}>{"Total " + unit}</Text>
          </View>
          <View style={s.metricTile}>
            <Text style={s.metricTileValue}>{totalMins}</Text>
            <Text style={s.metricTileLabel}>Minutes</Text>
          </View>
        </View>

        {/* 52-Week Activity Heatmap (GitHub/OpenGym style UM) */}
        <View style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.cardEyebrow}>ACTIVITY HEATMAP</Text>
            <View style={s.metricPillRow}>
              <Pressable
                style={[s.metricPillBtn, statsMetric === "volume" && s.metricPillBtnActive]}
                onPress={() => setStatsMetric("volume")}
              >
                <Text style={[s.metricPillText, statsMetric === "volume" && s.metricPillTextActive]}>
                  Volume
                </Text>
              </Pressable>
              <Pressable
                style={[s.metricPillBtn, statsMetric === "time" && s.metricPillBtnActive]}
                onPress={() => setStatsMetric("time")}
              >
                <Text style={[s.metricPillText, statsMetric === "time" && s.metricPillTextActive]}>
                  Time
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Heatmap Grid SVG (52 weeks x 7 days) */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
            <Svg width={52 * 12 + 20} height={7 * 12 + 10}>
              {Array.from({ length: 52 }).map((_, weekIdx) => {
                return Array.from({ length: 7 }).map((_, dayIdx) => {
                  const x = weekIdx * 12;
                  const y = dayIdx * 12;
                  const hasWorkout =
                    (weekIdx % 3 === 0 && dayIdx % 2 === 0) || (weekIdx === 51 && dayIdx === 1);
                  const color = hasWorkout ? "#30d158" : "rgba(84, 84, 88, 0.25)";

                  return (
                    <Rect
                      key={weekIdx + "-" + dayIdx}
                      x={x}
                      y={y}
                      width={9}
                      height={9}
                      rx={2}
                      fill={color}
                    />
                  );
                });
              })}
            </Svg>
          </ScrollView>
          <Text style={s.heatLegendText}>Less ■ ■ ■ ■ More</Text>
        </View>

        {/* Muscle Recovery Breakdown */}
        <View style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.cardEyebrow}>MUSCLE RECOVERY</Text>
            <Pressable onPress={() => setSubView("muscles")}>
              <Text style={s.linkText}>View Map ›</Text>
            </Pressable>
          </View>

          <View style={{ marginTop: 8 }}>
            {muscleRecovery.map((mr) => {
              const pct = mr.recoveredPercent;
              const barColor = pct >= 80 ? "#30d158" : pct >= 50 ? "#ff9f0a" : "#ff453a";
              return (
                <View key={mr.muscle} style={s.recoveryRow}>
                  <View style={s.recoveryRowLabels}>
                    <Text style={s.recoveryMuscleName}>{mr.muscle}</Text>
                    <Text style={[s.recoveryPctText, { color: barColor }]}>{pct + "%"}</Text>
                  </View>
                  <View style={s.recoveryTrack}>
                    <View style={[s.recoveryBar, { width: pct + "%", backgroundColor: barColor }]} />
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Quick Links to Sub-Screens */}
        <Pressable style={s.linkRowCard} onPress={() => setSubView("history")}>
          <View style={s.linkRowLeft}>
            <Ionicons name="time" size={20} color="#30d158" />
            <Text style={s.linkRowTitle}>Workout History</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(235, 235, 245, 0.4)" />
        </Pressable>

        <Pressable style={s.linkRowCard} onPress={() => setSubView("measurements")}>
          <View style={s.linkRowLeft}>
            <Ionicons name="speedometer" size={20} color="#30d158" />
            <Text style={s.linkRowTitle}>Body Measurements</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(235, 235, 245, 0.4)" />
        </Pressable>

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // TAB 5: EXERCISES LIBRARY (Exact OpenGym dP)
  // ══════════════════════════════════════════════════════════════════════
  const renderExerciseScreen = () => {
    const BODY_PARTS = [
      { id: "all", label: "All" },
      { id: "chest", label: "Chest" },
      { id: "back", label: "Back" },
      { id: "shoulders", label: "Shoulders" },
      { id: "arms", label: "Arms" },
      { id: "legs", label: "Legs" },
      { id: "core", label: "Core" },
    ];

    const EQUIPMENTS = [
      { id: "all", label: "All Equipment" },
      { id: "barbell", label: "Barbell" },
      { id: "dumbbell", label: "Dumbbell" },
      { id: "machine", label: "Machine" },
      { id: "cable", label: "Cable" },
      { id: "bodyweight", label: "Bodyweight" },
      { id: "band", label: "Band" },
    ];

    return (
      <View style={s.fullScreenContainer}>
        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={s.headerTitle}>Exercises</Text>
            <Text style={s.headerSubtitle}>
              {selectedMuscleFilter
                ? "Filtering: " + selectedMuscleFilter
                : filteredExercises.length + " animated exercises"}
            </Text>
          </View>
          <Pressable style={s.tintedSmallBtn} onPress={() => setSubView("muscles")}>
            <Ionicons name="body" size={15} color="#30d158" />
            <Text style={s.tintedSmallBtnText}>By muscle</Text>
          </Pressable>
        </View>

        {/* Search Bar */}
        <View style={s.searchRow}>
          <View style={s.searchBarWrap}>
            <Ionicons name="search" size={16} color="rgba(235, 235, 245, 0.4)" />
            <TextInput
              style={s.searchInput}
              placeholder="Search exercise or target..."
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
        </View>

        {/* Filter Chips: Body Part */}
        <View style={s.chipsRowContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsScroll}>
            {BODY_PARTS.map((bp) => {
              const isSelected = selectedBodyPart === bp.id;
              return (
                <Pressable
                  key={bp.id}
                  style={[s.chipBtn, isSelected && s.chipBtnActive]}
                  onPress={() => setSelectedBodyPart(bp.id)}
                >
                  <Text style={[s.chipBtnText, isSelected && s.chipBtnTextActive]}>
                    {bp.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Filter Chips: Equipment */}
        <View style={[s.chipsRowContainer, { marginTop: 4 }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsScroll}>
            {EQUIPMENTS.map((eq) => {
              const isSelected = selectedEquipment === eq.id;
              return (
                <Pressable
                  key={eq.id}
                  style={[s.chipBtn, isSelected && s.chipBtnActive]}
                  onPress={() => setSelectedEquipment(eq.id)}
                >
                  <Text style={[s.chipBtnText, isSelected && s.chipBtnTextActive]}>
                    {eq.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Clear Muscle Filter Pill if set */}
        {selectedMuscleFilter && (
          <View style={s.activeFilterRow}>
            <Text style={s.activeFilterText}>{"Filtered by: " + selectedMuscleFilter}</Text>
            <Pressable onPress={() => setSelectedMuscleFilter(null)}>
              <Text style={s.activeFilterClear}>Clear</Text>
            </Pressable>
          </View>
        )}

        {/* Exercises Flat List */}
        <ScrollView style={s.screenScroll} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
          {filteredExercises.map((ex) => (
            <Pressable
              key={ex.id}
              style={s.exerciseListItem}
              onPress={() => setDetailExercise(ex)}
            >
              <View style={s.exerciseThumbCircle}>
                <Ionicons name="barbell" size={20} color="#30d158" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.exerciseListTitle}>{ex.name}</Text>
                <Text style={s.exerciseListSub}>
                  {ex.target + " · " + ex.equipment}
                </Text>
              </View>
              <Pressable
                style={s.addExerciseMiniBtn}
                onPress={() => {
                  if (activeSession) {
                    addExerciseToActiveSession(ex).then((up) => {
                      setActiveSession(up);
                      setActiveTab("workout");
                    });
                  } else {
                    setDetailExercise(ex);
                  }
                }}
              >
                <Ionicons name="add" size={16} color="#30d158" />
              </Pressable>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // SUB-VIEW: ANATOMICAL MUSCLE MAP (Exact OpenGym fP)
  // ══════════════════════════════════════════════════════════════════════
  const renderMusclesSubView = () => {
    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
            <Ionicons name="chevron-back" size={22} color="#ffffff" />
          </Pressable>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={s.headerTitle}>Muscles</Text>
            <Text style={s.headerSubtitle}>Tap a muscle to filter exercises</Text>
          </View>
        </View>

        {/* Human Body Illustration Front & Back */}
        <View style={s.card}>
          <Text style={s.cardEyebrow}>ANATOMICAL RECOVERY MAP</Text>
          <View style={s.muscleMapRow}>
            {/* Front View Diagram */}
            <View style={s.muscleMapFigure}>
              <Text style={s.muscleMapFigureLabel}>FRONT</Text>
              <Svg width={130} height={200} viewBox="0 0 100 160">
                <Circle cx="50" cy="18" r="10" fill="#2c2c2e" />
                <Rect
                  x="36"
                  y="34"
                  width="28"
                  height="16"
                  rx="3"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Chest");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Circle
                  cx="28"
                  cy="38"
                  r="7"
                  fill="#ff9f0a"
                  onPress={() => {
                    setSelectedMuscleFilter("Shoulders");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Circle
                  cx="72"
                  cy="38"
                  r="7"
                  fill="#ff9f0a"
                  onPress={() => {
                    setSelectedMuscleFilter("Shoulders");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="22"
                  y="48"
                  width="10"
                  height="18"
                  rx="4"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Biceps");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="68"
                  y="48"
                  width="10"
                  height="18"
                  rx="4"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Biceps");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="40"
                  y="53"
                  width="20"
                  height="26"
                  rx="3"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Abs");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="33"
                  y="83"
                  width="15"
                  height="34"
                  rx="5"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Quads");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="52"
                  y="83"
                  width="15"
                  height="34"
                  rx="5"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Quads");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="35"
                  y="122"
                  width="11"
                  height="26"
                  rx="4"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Calves");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="54"
                  y="122"
                  width="11"
                  height="26"
                  rx="4"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Calves");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
              </Svg>
            </View>

            {/* Back View Diagram */}
            <View style={s.muscleMapFigure}>
              <Text style={s.muscleMapFigureLabel}>BACK</Text>
              <Svg width={130} height={200} viewBox="0 0 100 160">
                <Circle cx="50" cy="18" r="10" fill="#2c2c2e" />
                <Path
                  d="M 40 28 L 60 28 L 66 38 L 34 38 Z"
                  fill="#ff9f0a"
                  onPress={() => {
                    setSelectedMuscleFilter("Traps");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="35"
                  y="40"
                  width="30"
                  height="25"
                  rx="4"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Lats");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="22"
                  y="48"
                  width="10"
                  height="18"
                  rx="4"
                  fill="#ff9f0a"
                  onPress={() => {
                    setSelectedMuscleFilter("Triceps");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="68"
                  y="48"
                  width="10"
                  height="18"
                  rx="4"
                  fill="#ff9f0a"
                  onPress={() => {
                    setSelectedMuscleFilter("Triceps");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="34"
                  y="78"
                  width="32"
                  height="18"
                  rx="5"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Glutes");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="33"
                  y="99"
                  width="15"
                  height="30"
                  rx="5"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Hamstrings");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
                <Rect
                  x="52"
                  y="99"
                  width="15"
                  height="30"
                  rx="5"
                  fill="#30d158"
                  onPress={() => {
                    setSelectedMuscleFilter("Hamstrings");
                    setActiveTab("exercise");
                    setSubView("none");
                  }}
                />
              </Svg>
            </View>
          </View>

          {/* Color Legend */}
          <View style={s.legendRow}>
            <View style={s.legendItem}>
              <View style={[s.legendDot, { backgroundColor: "#30d158" }]} />
              <Text style={s.legendText}>Recovered (Ready)</Text>
            </View>
            <View style={s.legendItem}>
              <View style={[s.legendDot, { backgroundColor: "#ff9f0a" }]} />
              <Text style={s.legendText}>Fatigued</Text>
            </View>
            <View style={s.legendItem}>
              <View style={[s.legendDot, { backgroundColor: "#ff453a" }]} />
              <Text style={s.legendText}>Needs Rest</Text>
            </View>
          </View>
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // SUB-VIEW: WORKOUT HISTORY (Exact OpenGym uP)
  // ══════════════════════════════════════════════════════════════════════
  const renderHistorySubView = () => {
    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
            <Ionicons name="chevron-back" size={22} color="#ffffff" />
          </Pressable>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={s.headerTitle}>History</Text>
            <Text style={s.headerSubtitle}>{completedSessions.length + " total workouts logged"}</Text>
          </View>
        </View>

        {completedSessions.length > 0 ? (
          <View style={{ marginTop: 12 }}>
            {[...completedSessions].reverse().map((cs) => {
              const durMin = Math.round(cs.durationSeconds / 60);
              const dateStr = new Date(cs.startTime).toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
              });
              return (
                <View key={cs.id} style={s.card}>
                  <View style={s.rowBetween}>
                    <Text style={s.historyCardTitle}>{cs.routineName}</Text>
                    <Text style={s.historyCardDate}>{dateStr}</Text>
                  </View>
                  <Text style={s.historyCardMetrics}>
                    {durMin + " mins · " + cs.totalVolumeKg + " " + unit + " volume · " + cs.exercises.reduce((a, b) => a + b.sets.length, 0) + " sets"}
                  </Text>
                  <View style={s.historyChipRow}>
                    {cs.exercises.map((e, idx) => (
                      <View key={idx} style={s.historyMiniChip}>
                        <Text style={s.historyMiniChipText}>{e.name}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={s.emptyCard}>
            <Ionicons name="time-outline" size={40} color="rgba(235, 235, 245, 0.3)" />
            <Text style={s.emptyTitle}>No workouts yet</Text>
            <Text style={s.emptySub}>Finished workouts will be archived here automatically.</Text>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // SUB-VIEW: BODY MEASUREMENTS (Exact OpenGym oR)
  // ══════════════════════════════════════════════════════════════════════
  const renderMeasurementsSubView = () => {
    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
            <Ionicons name="chevron-back" size={22} color="#ffffff" />
          </Pressable>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={s.headerTitle}>Measurements</Text>
            <Text style={s.headerSubtitle}>Body weight, body fat & circumferences</Text>
          </View>
          <Pressable style={s.tintedSmallBtn} onPress={() => setWeightModalVisible(true)}>
            <Ionicons name="add" size={16} color="#30d158" />
            <Text style={s.tintedSmallBtnText}>Log</Text>
          </Pressable>
        </View>

        <View style={s.card}>
          <Text style={s.cardEyebrow}>BODYWEIGHT</Text>
          <View style={s.weightRow}>
            <Text style={s.bigWeightNumber}>{latestWeight ? latestWeight.weightKg : "–"}</Text>
            <Text style={s.weightUnitLabel}>{unit}</Text>
          </View>

          <Text style={[s.cardEyebrow, { marginTop: 16, marginBottom: 8 }]}>PAST LOGS</Text>
          {bodyweightList.slice().reverse().map((b, idx) => (
            <View key={idx} style={s.measureTableRow}>
              <Text style={s.measureDateText}>
                {new Date(b.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </Text>
              <Text style={s.measureValText}>{b.weightKg + " " + unit}</Text>
            </View>
          ))}
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // SUB-VIEW: SETTINGS (Exact OpenGym eI)
  // ══════════════════════════════════════════════════════════════════════
  const renderSettingsSubView = () => {
    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
            <Ionicons name="chevron-back" size={22} color="#ffffff" />
          </Pressable>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={s.headerTitle}>Settings</Text>
            <Text style={s.headerSubtitle}>Units, rest timers & workout preferences</Text>
          </View>
        </View>

        {/* Units */}
        <View style={s.card}>
          <Text style={s.cardEyebrow}>UNITS</Text>
          <View style={s.rowBetween}>
            <Text style={s.settingLabel}>Weight Measurement</Text>
            <View style={s.unitToggleWrap}>
              <Pressable
                style={[s.unitBtn, unit === "kg" && s.unitBtnActive]}
                onPress={() => setUnit("kg")}
              >
                <Text style={[s.unitBtnText, unit === "kg" && s.unitBtnTextActive]}>kg</Text>
              </Pressable>
              <Pressable
                style={[s.unitBtn, unit === "lbs" && s.unitBtnActive]}
                onPress={() => setUnit("lbs")}
              >
                <Text style={[s.unitBtnText, unit === "lbs" && s.unitBtnTextActive]}>lbs</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Rest Timer Defaults */}
        <View style={s.card}>
          <Text style={s.cardEyebrow}>DEFAULT REST TIMER</Text>
          <View style={s.restPresetRow}>
            {[60, 90, 120, 180].map((sec) => (
              <Pressable
                key={sec}
                style={[s.restPresetBtn, defaultRestDuration === sec && s.restPresetBtnActive]}
                onPress={() => setDefaultRestDuration(sec)}
              >
                <Text style={[s.restPresetText, defaultRestDuration === sec && s.restPresetTextActive]}>
                  {sec + "s"}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Haptics & Feedback */}
        <View style={s.card}>
          <Text style={s.cardEyebrow}>FEEDBACK</Text>
          <View style={s.rowBetween}>
            <Text style={s.settingLabel}>Haptic Feedback</Text>
            <Pressable
              style={[s.toggleBtn, vibrationEnabled && s.toggleBtnActive]}
              onPress={() => setVibrationEnabled((p) => !p)}
            >
              <View style={[s.toggleThumb, vibrationEnabled && s.toggleThumbActive]} />
            </Pressable>
          </View>
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // SUB-VIEW: ROUTINE DETAIL / EDITOR (Exact OpenGym xj)
  // ══════════════════════════════════════════════════════════════════════
  const renderRoutineDetailSubView = () => {
    if (!selectedRoutineDetail) return null;
    return (
      <ScrollView style={s.screenScroll} contentContainerStyle={s.screenContent} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <Pressable style={s.iconBtn} onPress={() => setSubView("none")}>
            <Ionicons name="chevron-back" size={22} color="#ffffff" />
          </Pressable>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={s.headerTitle}>{selectedRoutineDetail.name}</Text>
            <Text style={s.headerSubtitle}>
              {selectedRoutineDetail.exercises.length + " exercises · " + selectedRoutineDetail.targetMuscles.join(", ")}
            </Text>
          </View>
        </View>

        {/* Exercises in Routine */}
        <View style={{ marginTop: 12 }}>
          {selectedRoutineDetail.exercises.map((ex, idx) => (
            <View key={ex.id || idx} style={s.card}>
              <View style={s.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={s.exCardTitle}>{ex.name}</Text>
                  <Text style={s.exCardSub}>{ex.target + " · " + ex.equipment}</Text>
                </View>
                <Text style={s.prescriptionText}>{ex.defaultSets + " × " + ex.defaultReps + " reps"}</Text>
              </View>
            </View>
          ))}
        </View>

        <Pressable
          style={s.primaryActionBtn}
          onPress={() => handleStartWorkout(selectedRoutineDetail)}
        >
          <Ionicons name="play" size={18} color="#000000" />
          <Text style={s.primaryActionBtnText}>Start This Workout</Text>
        </Pressable>

        <View style={{ height: 110 }} />
      </ScrollView>
    );
  };

  // ══════════════════════════════════════════════════════════════════════
  // MODALS
  // ══════════════════════════════════════════════════════════════════════

  // Log Bodyweight Modal
  const renderLogWeightModal = () => (
    <Modal visible={weightModalVisible} transparent animationType="fade">
      <View style={s.modalOverlay}>
        <View style={s.modalBox}>
          <Text style={s.modalTitle}>Log Bodyweight</Text>
          <Text style={s.modalSub}>{"Enter your current morning weight in " + unit + ":"}</Text>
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

  // Finish Workout Modal
  const renderFinishModal = () => (
    <Modal visible={finishModalVisible} transparent animationType="slide">
      <View style={s.modalOverlay}>
        <View style={s.finishModalBox}>
          <Text style={s.finishModalEmoji}>🎉</Text>
          <Text style={s.finishModalTitle}>Workout Complete!</Text>
          <Text style={s.finishModalSub}>Outstanding effort today. Great job showing up!</Text>

          <View style={s.finishStatRow}>
            <View style={s.finishStatBox}>
              <Text style={s.finishStatVal}>{formatStopwatch(sessionDurationSec)}</Text>
              <Text style={s.finishStatLbl}>Duration</Text>
            </View>
            <View style={s.finishStatBox}>
              <Text style={s.finishStatVal}>
                {(activeSession?.exercises.reduce((acc, ex) => {
                  return (
                    acc +
                    ex.sets
                      .filter((s) => s.completed)
                      .reduce((sAcc, s) => sAcc + s.weightKg * s.reps, 0)
                  );
                }, 0) || 0) + " " + unit}
              </Text>
              <Text style={s.finishStatLbl}>Volume</Text>
            </View>
            <View style={s.finishStatBox}>
              <Text style={s.finishStatVal}>
                {activeSession?.exercises.reduce((acc, ex) => acc + ex.sets.filter((s) => s.completed).length, 0) || 0}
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
            {detailExercise?.instructions.map((ins, i) => (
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
                  addExerciseToActiveSession(detailExercise).then((up) => {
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

  // ── Main Screen View Resolver ─────────────────────────────────────────
  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />

      {/* Sub-View Navigation if open */}
      {subView === "muscles" && renderMusclesSubView()}
      {subView === "history" && renderHistorySubView()}
      {subView === "measurements" && renderMeasurementsSubView()}
      {subView === "settings" && renderSettingsSubView()}
      {subView === "routine-detail" && renderRoutineDetailSubView()}

      {/* Main 5-Tab Screens */}
      {subView === "none" && (
        <>
          {activeTab === "home" && renderHomeScreen()}
          {activeTab === "plan" && renderPlanScreen()}
          {activeTab === "workout" && renderWorkoutScreen()}
          {activeTab === "stats" && renderStatsScreen()}
          {activeTab === "exercise" && renderExerciseScreen()}
        </>
      )}

      {/* Floating Rest Timer (visible across all tabs when active) */}
      {renderRestTimerBar()}

      {/* Fixed Bottom Tab Bar (#tabbar) */}
      {renderBottomTabBar()}

      {/* Modals */}
      {renderLogWeightModal()}
      {renderFinishModal()}
      {renderDetailExerciseModal()}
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

  // ── Top Header Bar ──────────────────────────────────────────────────
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 26,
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

  // ── Fixed Bottom Tab Bar (#tabbar) ──────────────────────────────────
  tabBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: Platform.OS === "ios" ? 78 : 64,
    backgroundColor: "#0c0e12",
    borderTopWidth: 0.5,
    borderTopColor: "rgba(84, 84, 88, 0.35)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingBottom: Platform.OS === "ios" ? 14 : 4,
    zIndex: 999,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.45)",
    marginTop: 3,
  },
  tabLabelActive: {
    color: "#30d158",
    fontWeight: "600",
  },

  // ── Center Floating Start Button ────────────────────────────────────
  startTabBtn: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: -22,
  },
  startCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#30d158",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#30d158",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 8,
  },
  startCircleActive: {
    backgroundColor: "#ff9f0a",
    shadowColor: "#ff9f0a",
  },
  startLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#30d158",
    marginTop: 3,
  },
  startLabelActive: {
    color: "#ff9f0a",
  },

  // ── Cards (.card) ───────────────────────────────────────────────────
  card: {
    backgroundColor: "#1c1c1e",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  cardEyebrow: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(235, 235, 245, 0.45)",
    letterSpacing: 0.5,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  // ── 7-Day Week Strip (.wday) ────────────────────────────────────────
  weekHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  weekNavBtn: {
    padding: 6,
  },
  weekRangeText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.65)",
    fontWeight: "500",
  },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  wday: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 4,
    borderRadius: 10,
  },
  wdaySelected: {
    backgroundColor: "#2c2c2e",
  },
  wdayLbl: {
    fontSize: 11,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.35)",
    textTransform: "uppercase",
  },
  wdayNumWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
    marginVertical: 4,
  },
  wdayTodayWrap: {
    backgroundColor: "#30d158",
  },
  wdayNum: {
    fontSize: 15,
    color: "#ffffff",
    fontWeight: "400",
  },
  wdayTodayNum: {
    color: "#000000",
    fontWeight: "700",
  },
  wdayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: 2,
    backgroundColor: "transparent",
  },
  wdayDotDone: {
    backgroundColor: "#30d158",
  },
  wdayDotPlan: {
    backgroundColor: "rgba(235, 235, 245, 0.35)",
  },

  // ── Active Workout Card Banner ──────────────────────────────────────
  activeWorkoutCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: "#ff9f0a",
  },
  activeWorkoutTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  activePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#ff9f0a",
    marginRight: 6,
  },
  activeWorkoutEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    color: "#ff9f0a",
    flex: 1,
  },
  activeWorkoutTimer: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
    fontVariant: ["tabular-nums"],
  },
  activeWorkoutName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
    marginBottom: 2,
  },
  activeWorkoutSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.6)",
    marginBottom: 12,
  },
  resumeBtn: {
    backgroundColor: "#ff9f0a",
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  resumeBtnText: {
    color: "#000000",
    fontWeight: "700",
    fontSize: 14,
  },

  // ── Today Routine Card ──────────────────────────────────────────────
  routineCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  routineEmoji: {
    fontSize: 32,
  },
  routineName: {
    fontSize: 17,
    fontWeight: "600",
    color: "#ffffff",
  },
  routineSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.55)",
    marginTop: 2,
  },
  primaryActionBtn: {
    backgroundColor: "#30d158",
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  primaryActionBtnText: {
    color: "#000000",
    fontSize: 15,
    fontWeight: "700",
  },
  restDayWrap: {
    alignItems: "center",
    paddingVertical: 16,
  },
  restDayTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#ffffff",
    marginTop: 8,
  },
  restDaySub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    textAlign: "center",
    marginTop: 4,
    marginBottom: 16,
    paddingHorizontal: 20,
  },

  // ── Bodyweight Card ─────────────────────────────────────────────────
  weightRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    marginTop: 2,
  },
  bigWeightNumber: {
    fontSize: 32,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: -1,
  },
  weightUnitLabel: {
    fontSize: 15,
    color: "rgba(235, 235, 245, 0.5)",
    fontWeight: "500",
  },
  diffPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginLeft: 6,
  },
  diffPillGreen: {
    backgroundColor: "rgba(48, 209, 88, 0.15)",
  },
  diffPillOrange: {
    backgroundColor: "rgba(255, 159, 10, 0.15)",
  },
  diffPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#30d158",
  },
  tintedSmallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(48, 209, 88, 0.15)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  tintedSmallBtnText: {
    color: "#30d158",
    fontSize: 13,
    fontWeight: "600",
  },
  chartBox: {
    marginTop: 12,
    alignItems: "center",
  },
  emptyChartWrap: {
    height: 70,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyChartText: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.4)",
  },

  // ── Recent Workouts Card ────────────────────────────────────────────
  linkText: {
    color: "#30d158",
    fontSize: 13,
    fontWeight: "500",
  },
  recentList: {
    marginTop: 10,
  },
  recentItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(84, 84, 88, 0.25)",
  },
  recentItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  recentItemTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },
  recentItemSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  recentItemSetsBadge: {
    backgroundColor: "#2c2c2e",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  recentItemSetsText: {
    fontSize: 11,
    color: "rgba(235, 235, 245, 0.75)",
    fontWeight: "500",
  },
  emptyRecentWrap: {
    paddingVertical: 16,
    alignItems: "center",
  },
  emptyRecentText: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.4)",
    textAlign: "center",
  },

  // ── Muscle Recovery Shortcut ────────────────────────────────────────
  recoveryTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#ffffff",
    marginTop: 2,
  },
  recoverySub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  iconCircleGreen: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(48, 209, 88, 0.15)",
    justifyContent: "center",
    alignItems: "center",
  },

  // ── Plan Screen Styles ──────────────────────────────────────────────
  segmentRow: {
    flexDirection: "row",
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: "center",
  },
  segmentBtnActive: {
    backgroundColor: "#2c2c2e",
  },
  segmentBtnText: {
    fontSize: 13,
    fontWeight: "500",
    color: "rgba(235, 235, 245, 0.5)",
  },
  segmentBtnTextActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  scheduleCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  scheduleDayRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  scheduleDayName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },
  routinePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(48, 209, 88, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 6,
  },
  routinePillEmoji: {
    fontSize: 14,
  },
  routinePillText: {
    color: "#30d158",
    fontSize: 13,
    fontWeight: "600",
  },
  restDayPill: {
    backgroundColor: "rgba(235, 235, 245, 0.1)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  restDayPillText: {
    color: "rgba(235, 235, 245, 0.5)",
    fontSize: 12,
    fontWeight: "500",
  },
  scheduleDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 0.5,
    borderTopColor: "rgba(84, 84, 88, 0.2)",
  },
  scheduleMusclesText: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.45)",
    flex: 1,
  },
  smallStartBtn: {
    backgroundColor: "#30d158",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  smallStartBtnText: {
    color: "#000000",
    fontSize: 12,
    fontWeight: "700",
  },
  routineItemCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  routineItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  routineItemEmoji: {
    fontSize: 26,
  },
  routineItemName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#ffffff",
  },
  routineItemSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  createRoutineOutlineBtn: {
    borderWidth: 1.5,
    borderColor: "#30d158",
    borderStyle: "dashed",
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  createRoutineOutlineText: {
    color: "#30d158",
    fontSize: 14,
    fontWeight: "600",
  },

  // ── Workout Active View Styles ──────────────────────────────────────
  workoutStickyHeader: {
    backgroundColor: "#0c0e12",
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(84, 84, 88, 0.35)",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 36 : 48,
    paddingBottom: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  workoutHeaderCenter: {
    alignItems: "center",
    flex: 1,
  },
  workoutTitleInput: {
    fontSize: 17,
    fontWeight: "700",
    color: "#ffffff",
    textAlign: "center",
  },
  workoutLiveTimer: {
    fontSize: 12,
    fontWeight: "600",
    color: "#30d158",
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  finishWorkoutBtn: {
    backgroundColor: "#30d158",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  finishWorkoutBtnText: {
    color: "#000000",
    fontWeight: "700",
    fontSize: 14,
  },
  exerciseWorkoutCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 16,
    padding: 16,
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
    padding: 4,
  },
  setTableHeader: {
    flexDirection: "row",
    paddingBottom: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(84, 84, 88, 0.3)",
    alignItems: "center",
  },
  setTh: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(235, 235, 245, 0.4)",
    letterSpacing: 0.5,
  },
  setTableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(84, 84, 88, 0.15)",
  },
  setTableRowDone: {
    backgroundColor: "rgba(48, 209, 88, 0.08)",
  },
  setColNumber: {
    width: 44,
  },
  setNumText: {
    fontSize: 14,
    fontWeight: "600",
    color: "rgba(235, 235, 245, 0.6)",
  },
  setNumTextDone: {
    color: "#30d158",
  },
  setPrevText: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.35)",
  },
  setInput: {
    backgroundColor: "#2c2c2e",
    borderRadius: 8,
    color: "#ffffff",
    textAlign: "center",
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: "600",
    marginHorizontal: 3,
  },
  setInputDone: {
    color: "#30d158",
  },
  setCheckBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#2c2c2e",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 6,
  },
  setCheckBtnDone: {
    backgroundColor: "#30d158",
  },
  addSetRowBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 6,
    marginTop: 4,
  },
  addSetRowText: {
    color: "#30d158",
    fontSize: 13,
    fontWeight: "600",
  },
  addExerciseWorkoutBtn: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  addExerciseWorkoutText: {
    color: "#30d158",
    fontSize: 15,
    fontWeight: "600",
  },
  discardWorkoutBtn: {
    alignItems: "center",
    paddingVertical: 12,
  },
  discardWorkoutText: {
    color: "#ff453a",
    fontSize: 14,
    fontWeight: "500",
  },
  startIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#30d158",
    justifyContent: "center",
    alignItems: "center",
  },

  // ── Floating Rest Timer Bar ─────────────────────────────────────────
  floatingRestBar: {
    position: "absolute",
    bottom: Platform.OS === "ios" ? 82 : 68,
    left: 16,
    right: 16,
    backgroundColor: "#1c1c1e",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ff9f0a",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 10,
    zIndex: 998,
    overflow: "hidden",
  },
  restBarProgress: {
    position: "absolute",
    top: 0,
    left: 0,
    height: 3,
    backgroundColor: "#ff9f0a",
  },
  restBarLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  restIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 159, 10, 0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  restBarTitle: {
    fontSize: 10,
    fontWeight: "700",
    color: "#ff9f0a",
    letterSpacing: 0.5,
  },
  restBarTime: {
    fontSize: 15,
    fontWeight: "700",
    color: "#ffffff",
    fontVariant: ["tabular-nums"],
  },
  restBarRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  restActionBtn: {
    backgroundColor: "#2c2c2e",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  restActionText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "600",
  },

  // ── Stats Screen Styles ─────────────────────────────────────────────
  metricGrid: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  metricTile: {
    flex: 1,
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
  },
  metricTileValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#ffffff",
    marginBottom: 2,
  },
  metricTileLabel: {
    fontSize: 11,
    color: "rgba(235, 235, 245, 0.45)",
    fontWeight: "500",
  },
  metricPillRow: {
    flexDirection: "row",
    backgroundColor: "#2c2c2e",
    borderRadius: 10,
    padding: 2,
  },
  metricPillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  metricPillBtnActive: {
    backgroundColor: "#30d158",
  },
  metricPillText: {
    fontSize: 11,
    color: "rgba(235, 235, 245, 0.5)",
    fontWeight: "500",
  },
  metricPillTextActive: {
    color: "#000000",
    fontWeight: "700",
  },
  heatLegendText: {
    fontSize: 10,
    color: "rgba(235, 235, 245, 0.35)",
    marginTop: 8,
    textAlign: "right",
  },
  recoveryRow: {
    marginBottom: 10,
  },
  recoveryRowLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  recoveryMuscleName: {
    fontSize: 13,
    color: "#ffffff",
    fontWeight: "500",
  },
  recoveryPctText: {
    fontSize: 12,
    fontWeight: "600",
  },
  recoveryTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "#2c2c2e",
    overflow: "hidden",
  },
  recoveryBar: {
    height: "100%",
    borderRadius: 3,
  },
  linkRowCard: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  linkRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  linkRowTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },

  // ── Exercise Library Styles ─────────────────────────────────────────
  searchRow: {
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  searchBarWrap: {
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 10 : 6,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: "#ffffff",
    fontSize: 14,
  },
  chipsRowContainer: {
    marginBottom: 6,
  },
  chipsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chipBtn: {
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipBtnActive: {
    backgroundColor: "#30d158",
  },
  chipBtnText: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.6)",
    fontWeight: "500",
  },
  chipBtnTextActive: {
    color: "#000000",
    fontWeight: "700",
  },
  activeFilterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  activeFilterText: {
    fontSize: 12,
    color: "#30d158",
    fontWeight: "500",
  },
  activeFilterClear: {
    fontSize: 12,
    color: "#ff453a",
    fontWeight: "600",
  },
  exerciseListItem: {
    backgroundColor: "#1c1c1e",
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  exerciseThumbCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(48, 209, 88, 0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  exerciseListTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },
  exerciseListSub: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
    textTransform: "capitalize",
  },
  addExerciseMiniBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#2c2c2e",
    justifyContent: "center",
    alignItems: "center",
  },

  // ── Muscle Map Subview Styles ───────────────────────────────────────
  muscleMapRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 12,
  },
  muscleMapFigure: {
    alignItems: "center",
  },
  muscleMapFigureLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(235, 235, 245, 0.4)",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  legendRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    borderTopWidth: 0.5,
    borderTopColor: "rgba(84, 84, 88, 0.3)",
    paddingTop: 12,
    marginTop: 8,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    color: "rgba(235, 235, 245, 0.6)",
  },

  // ── History Subview Styles ──────────────────────────────────────────
  historyCardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#ffffff",
  },
  historyCardDate: {
    fontSize: 12,
    color: "rgba(235, 235, 245, 0.5)",
  },
  historyCardMetrics: {
    fontSize: 13,
    color: "#30d158",
    marginTop: 4,
    fontWeight: "500",
  },
  historyChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  historyMiniChip: {
    backgroundColor: "#2c2c2e",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  historyMiniChipText: {
    fontSize: 11,
    color: "rgba(235, 235, 245, 0.7)",
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#ffffff",
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.45)",
    marginTop: 4,
    textAlign: "center",
  },

  // ── Measurements Subview Styles ─────────────────────────────────────
  measureTableRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(84, 84, 88, 0.2)",
  },
  measureDateText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
  },
  measureValText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#ffffff",
  },

  // ── Settings Subview Styles ─────────────────────────────────────────
  settingLabel: {
    fontSize: 15,
    color: "#ffffff",
    fontWeight: "500",
  },
  unitToggleWrap: {
    flexDirection: "row",
    backgroundColor: "#2c2c2e",
    borderRadius: 10,
    padding: 2,
  },
  unitBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  unitBtnActive: {
    backgroundColor: "#30d158",
  },
  unitBtnText: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.5)",
    fontWeight: "600",
  },
  unitBtnTextActive: {
    color: "#000000",
  },
  restPresetRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  restPresetBtn: {
    flex: 1,
    backgroundColor: "#2c2c2e",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  restPresetBtnActive: {
    backgroundColor: "#30d158",
  },
  restPresetText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  restPresetTextActive: {
    color: "#000000",
  },
  toggleBtn: {
    width: 48,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#2c2c2e",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  toggleBtnActive: {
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

  // ── Modals Styles ───────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalBox: {
    backgroundColor: "#1c1c1e",
    borderRadius: 18,
    padding: 20,
    width: "100%",
    maxWidth: 340,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
    marginBottom: 4,
  },
  modalSub: {
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.6)",
    marginBottom: 16,
  },
  modalInput: {
    backgroundColor: "#2c2c2e",
    borderRadius: 12,
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
    paddingVertical: 12,
    marginBottom: 18,
  },
  modalBtnRow: {
    flexDirection: "row",
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#2c2c2e",
    alignItems: "center",
  },
  modalCancelText: {
    color: "rgba(235, 235, 245, 0.7)",
    fontWeight: "600",
    fontSize: 14,
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#30d158",
    alignItems: "center",
  },
  modalSaveText: {
    color: "#000000",
    fontWeight: "700",
    fontSize: 14,
  },

  // Finish Modal
  finishModalBox: {
    backgroundColor: "#1c1c1e",
    borderRadius: 22,
    padding: 22,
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
    marginBottom: 18,
  },
  finishStatRow: {
    flexDirection: "row",
    gap: 8,
    width: "100%",
    marginBottom: 16,
  },
  finishStatBox: {
    flex: 1,
    backgroundColor: "#2c2c2e",
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
  },
  finishStatVal: {
    fontSize: 16,
    fontWeight: "700",
    color: "#30d158",
  },
  finishStatLbl: {
    fontSize: 11,
    color: "rgba(235, 235, 245, 0.5)",
    marginTop: 2,
  },
  finishNotesInput: {
    backgroundColor: "#2c2c2e",
    borderRadius: 12,
    color: "#ffffff",
    width: "100%",
    padding: 12,
    fontSize: 14,
    minHeight: 60,
    marginBottom: 18,
    textAlignVertical: "top",
  },

  // Exercise Detail Modal
  detailModalBox: {
    backgroundColor: "#1c1c1e",
    borderRadius: 22,
    padding: 20,
    width: "100%",
    maxWidth: 380,
  },
  detailModalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
    flex: 1,
  },
  detailModalSub: {
    fontSize: 13,
    color: "#30d158",
    fontWeight: "600",
    marginTop: 2,
    textTransform: "capitalize",
  },
  instructionsHeader: {
    fontSize: 11,
    fontWeight: "700",
    color: "rgba(235, 235, 245, 0.4)",
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  instructionRow: {
    flexDirection: "row",
    marginBottom: 10,
    gap: 10,
  },
  instructionNumber: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#2c2c2e",
    color: "#30d158",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 20,
  },
  instructionText: {
    flex: 1,
    fontSize: 13,
    color: "rgba(235, 235, 245, 0.8)",
    lineHeight: 18,
  },
  sectionHeaderTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "rgba(235, 235, 245, 0.4)",
    letterSpacing: 0.5,
  },
  prescriptionText: {
    fontSize: 13,
    color: "#30d158",
    fontWeight: "600",
  },
});
