/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  Calculator, 
  Plus, 
  Trash2, 
  FileDown, 
  Layout, 
  Settings2, 
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Edit3,
  X,
  Check,
  Files,
  Copy,
  RefreshCw,
  Eye,
  Printer,
  History,
  RotateCcw,
  Archive
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';

import { AppState, StudyUnit, BloomLevel, QuestionModel, CalculationResult, Question, ObjectiveSubType } from './types';
import { DEFAULT_BLOOM_LEVELS, DEFAULT_UNITS } from './constants';
import { cn } from './lib/utils';

export default function App() {
  const [state, setState] = useState<AppState>({
    subjectName: 'الفيزياء الأساسية',
    totalMarks: 100,
    totalQuestions: 40,
    model: 'hybrid',
    units: DEFAULT_UNITS,
    bloomLevels: DEFAULT_BLOOM_LEVELS,
    hybridRatio: 0.6,
    questions: [
      { id: '1', text: 'ما هو تعريف السرعة المتجهة؟', unitId: DEFAULT_UNITS[0].id, bloomLevelId: DEFAULT_BLOOM_LEVELS[0].id, type: 'objective', subType: 'mcq', difficulty: 'easy' },
      { id: '2', text: 'اشرح قانون نيوتن الثاني للحركة.', unitId: DEFAULT_UNITS[0].id, bloomLevelId: DEFAULT_BLOOM_LEVELS[1].id, type: 'essay', difficulty: 'medium' },
      { id: '3', text: 'احسب التسارع لجسم كتلته 5 كجم وقوة 20 نيوتن.', unitId: DEFAULT_UNITS[0].id, bloomLevelId: DEFAULT_BLOOM_LEVELS[2].id, type: 'objective', subType: 'completion', difficulty: 'medium' },
    ],
    trash: [],
    selectedQuestionIds: [],
    generatedExams: [],
  });

  const [activeTab, setActiveTab] = useState<'input' | 'result' | 'comparison' | 'bank' | 'exams'>('input');
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [selectedCell, setSelectedCell] = useState<{unitId: string, bloomLevelId: string} | null>(null);
  const [previewExamModel, setPreviewExamModel] = useState<{ id: string; name: string; questionIds: string[] } | null>(null);
  const [formType, setFormType] = useState<'objective' | 'essay'>('objective');
  const [inlineEditingId, setInlineEditingId] = useState<string | null>(null);
  const [showTrash, setShowTrash] = useState(false);

  // Persistence: Load from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('shajarat_mowasafat_state');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setState(prev => ({
          ...prev,
          ...parsed,
          // Ensure defaults if missing
          questions: parsed.questions || prev.questions,
          trash: parsed.trash || [],
          units: parsed.units || prev.units,
          bloomLevels: parsed.bloomLevels || prev.bloomLevels
        }));
      } catch (e) {
        console.error('Failed to load saved state', e);
      }
    }
  }, []);

  // Persistence: Save to localStorage on state changes
  useEffect(() => {
    const stateToSave = {
      subjectName: state.subjectName,
      totalMarks: state.totalMarks,
      totalQuestions: state.totalQuestions,
      model: state.model,
      units: state.units,
      bloomLevels: state.bloomLevels,
      hybridRatio: state.hybridRatio,
      questions: state.questions,
      trash: state.trash
    };
    localStorage.setItem('shajarat_mowasafat_state', JSON.stringify(stateToSave));
  }, [state.subjectName, state.totalMarks, state.totalQuestions, state.model, state.units, state.bloomLevels, state.hybridRatio, state.questions, state.trash]);

  useEffect(() => {
    if (editingQuestion) {
      setFormType(editingQuestion.type);
    } else {
      setFormType('objective');
    }
  }, [editingQuestion]);

  // Calculations
  const totalHours = useMemo(() => state.units.reduce((acc, unit) => acc + unit.hours, 0), [state.units]);
  
  const calculateForModel = (model: QuestionModel) => {
    if (totalHours === 0) return [];
    const res: CalculationResult[] = [];
    state.units.forEach(unit => {
      const riu = (unit.hours / totalHours) * 100;
      state.bloomLevels.forEach(level => {
        const rwc = (riu * level.weight) / 100;
        const marks = (rwc / 100) * state.totalMarks;
        const qCount = (rwc / 100) * state.totalQuestions;
        
        let objectiveMarks = 0;
        let essayMarks = 0;

        if (model === 'hybrid') {
          objectiveMarks = marks * state.hybridRatio;
          essayMarks = marks * (1 - state.hybridRatio);
        } else if (model === 'objective') {
          objectiveMarks = marks;
        } else {
          essayMarks = marks;
        }

        res.push({
          unitId: unit.id,
          bloomLevelId: level.id,
          relativeImportance: riu,
          relativeWeight: rwc,
          numberOfQuestions: Math.round(qCount),
          marks: marks,
          objectiveMarks,
          essayMarks,
        });
      });
    });
    return res;
  };

  const results = useMemo(() => calculateForModel(state.model), [state, totalHours]);
  const comparisonResults = useMemo(() => ({
    objective: calculateForModel('objective'),
    essay: calculateForModel('essay'),
    hybrid: calculateForModel('hybrid'),
  }), [state, totalHours]);

  const totalCalculatedMarks = useMemo(() => results.reduce((acc, r) => acc + r.marks, 0), [results]);
  const totalCalculatedQuestions = useMemo(() => results.reduce((acc, r) => acc + r.numberOfQuestions, 0), [results]);
  
  const unitTotals = useMemo(() => {
    return state.units.map(unit => {
      const unitMarks = results
        .filter(r => r.unitId === unit.id)
        .reduce((acc, r) => acc + r.marks, 0);
      return { id: unit.id, name: unit.name, total: unitMarks };
    });
  }, [state.units, results]);

  // Handlers
  const addUnit = () => {
    const newUnit: StudyUnit = {
      id: Math.random().toString(36).substr(2, 9),
      name: `وحدة جديدة ${state.units.length + 1}`,
      hours: 1
    };
    setState(prev => ({ ...prev, units: [...prev.units, newUnit] }));
  };

  const removeUnit = (id: string) => {
    if (window.confirm('بعد حذف الوحدة، ستنتقل جميع الأسئلة المرتبطة بها إلى سلة المهملات. هل أنت متأكد؟')) {
      setState(prev => {
        const questionsToTrash = prev.questions.filter(q => q.unitId === id);
        return {
          ...prev,
          units: prev.units.filter(u => u.id !== id),
          questions: prev.questions.filter(q => q.unitId !== id),
          trash: [...questionsToTrash, ...prev.trash]
        };
      });
    }
  };

  const updateUnit = (id: string, field: keyof StudyUnit, value: any) => {
    setState(prev => ({
      ...prev,
      units: prev.units.map(u => u.id === id ? { ...u, [field]: value } : u)
    }));
  };

  const updateBloomWeight = (id: string, weight: number) => {
    setState(prev => ({
      ...prev,
      bloomLevels: prev.bloomLevels.map(l => l.id === id ? { ...l, weight } : l)
    }));
  };

  const addQuestion = (q: Omit<Question, 'id'>) => {
    const newQuestion: Question = { ...q, id: Math.random().toString(36).substr(2, 9) };
    setState(prev => ({ ...prev, questions: [newQuestion, ...prev.questions] }));
  };

  const getSubTypeLabel = (subType?: ObjectiveSubType) => {
    switch (subType) {
      case 'mcq': return 'اختيار من متعدد';
      case 'true-false': return 'صح وخطأ';
      case 'matching': return 'مزاوجة';
      case 'completion': return 'أكمل';
      default: return '';
    }
  };

  const removeQuestion = (id: string) => {
    setState(prev => {
      const questionToMove = prev.questions.find(q => q.id === id);
      if (!questionToMove) return prev;
      return {
        ...prev,
        questions: prev.questions.filter(q => q.id !== id),
        trash: [questionToMove, ...prev.trash]
      };
    });
  };

  const restoreQuestion = (id: string) => {
    setState(prev => {
      const questionToRestore = prev.trash.find(q => q.id === id);
      if (!questionToRestore) return prev;
      return {
        ...prev,
        trash: prev.trash.filter(q => q.id !== id),
        questions: [questionToRestore, ...prev.questions]
      };
    });
  };

  const permanentlyDeleteQuestion = (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذا السؤال نهائياً؟ لا يمكن التراجع عن هذه الخطوة.')) {
      setState(prev => ({
        ...prev,
        trash: prev.trash.filter(q => q.id !== id)
      }));
    }
  };

  const emptyTrash = () => {
    if (window.confirm('هل أنت متأكد من مسح سلة المهملات بالكامل؟ لا يمكن التراجع عن هذه الخطوة.')) {
      setState(prev => ({ ...prev, trash: [] }));
    }
  };

  const updateQuestion = (q: Question) => {
    setState(prev => ({
      ...prev,
      questions: prev.questions.map(item => item.id === q.id ? q : item)
    }));
    setEditingQuestion(null);
  };

  const toggleQuestionSelection = (id: string) => {
    setState(prev => {
      const isSelected = prev.selectedQuestionIds.includes(id);
      return {
        ...prev,
        selectedQuestionIds: isSelected 
          ? prev.selectedQuestionIds.filter(qid => qid !== id)
          : [...prev.selectedQuestionIds, id]
      };
    });
  };

  const generateThreeModels = () => {
    const models = ['نموذج أ', 'نموذج ب', 'نموذج ج'].map((name, idx) => {
      const modelQuestions: string[] = [];
      const shuffledBank = [...state.questions].sort(() => Math.random() - 0.5);

      results.forEach(cell => {
        const required = cell.numberOfQuestions;
        if (required <= 0) return;

        // Filter and shuffle matching questions for this specific cell
        const pool = shuffledBank.filter(q => q.unitId === cell.unitId && q.bloomLevelId === cell.bloomLevelId);
        
        // Distribution logic: try to rotate or pick unique if possible
        // For simplicity in this logic, we pick different starts based on idx
        for (let i = 0; i < required; i++) {
          const qIndex = (idx * required + i) % (pool.length || 1);
          if (pool[qIndex]) {
            modelQuestions.push(pool[qIndex].id);
          }
        }
      });

      return { id: `model-${idx}`, name, questionIds: modelQuestions };
    });

    setState(prev => ({ ...prev, generatedExams: models }));
    setActiveTab('exams');
  };

  const exportExamToWord = (modelIdx: number) => {
    const model = state.generatedExams[modelIdx];
    if (!model) return;

    const questions = model.questionIds.map(id => state.questions.find(q => q.id === id)).filter(Boolean);
    
    let htmlContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset='utf-8'><title>${model.name}</title>
      <style>
        body { font-family: 'Cairo', Arial, sans-serif; direction: rtl; }
        .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
        .question { margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 10px; }
        .meta { font-size: 10px; color: #666; }
      </style>
      </head>
      <body>
        <div class="header">
          <h1>${state.subjectName}</h1>
          <h3>${model.name}</h3>
          <p>الدرجة الكلية: ${state.totalMarks} | الزمن: ساعتان</p>
        </div>
        ${questions.map((q, i) => `
          <div class="question">
            <p><strong>س${i + 1}:</strong> ${q?.text}</p>
            <div class="meta">
              <span>الوحدة: ${state.units.find(u => u.id === q?.unitId)?.name}</span> | 
              <span>المستوى: ${state.bloomLevels.find(l => l.id === q?.bloomLevelId)?.name}</span> |
              <span>النوع: ${q?.type === 'objective' ? `موضوعي (${getSubTypeLabel(q?.subType)})` : 'مقالي'}</span>
            </div>
          </div>
        `).join('')}
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${state.subjectName}-${model.name}.doc`;
    link.click();
  };

  const exportExamToPDF = (modelIdx: number) => {
    const model = state.generatedExams[modelIdx];
    if (!model) return;
    const questions = model.questionIds.map(id => state.questions.find(q => q.id === id)).filter(Boolean);

    const doc = new jsPDF({ orientation: 'portrait' });
    doc.setFontSize(18);
    doc.text(state.subjectName, 105, 20, { align: 'center' });
    doc.setFontSize(14);
    doc.text(model.name, 105, 30, { align: 'center' });
    doc.line(20, 35, 190, 35);

    let y = 45;
    questions.forEach((q, i) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(12);
      const lines = doc.splitTextToSize(`${i + 1}. ${q?.text}`, 160);
      doc.text(lines, 190, y, { align: 'right' });
      y += (lines.length * 7) + 5;
    });

    doc.save(`${state.subjectName}-${model.name}.pdf`);
  };

  const exportBankToExcel = () => {
    const wb = XLSX.utils.book_new();
    const data = state.questions.map(q => ({
      'نص السؤال': q.text,
      'الوحدة': state.units.find(u => u.id === q.unitId)?.name || 'غير معروف',
      'مستوى بلوم': state.bloomLevels.find(l => l.id === q.bloomLevelId)?.name || 'غير معروف',
      'النوع': q.type === 'objective' ? 'موضوعي' : 'مقالي',
      'تصنيف النوع': q.type === 'objective' ? getSubTypeLabel(q.subType) : '-',
      'الصعوبة': q.difficulty === 'easy' ? 'سهل' : q.difficulty === 'medium' ? 'متوسط' : 'صعب'
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'بنك الأسئلة');
    XLSX.writeFile(wb, `بنك-أسئلة-${state.subjectName}.xlsx`);
  };

  const exportToPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', format: 'a4' });
    const headers = [['المحتوى', ...state.bloomLevels.map(l => l.name), 'المجموع']];
    const data = state.units.map(unit => {
      const row = [unit.name];
      let rowTotal = 0;
      state.bloomLevels.forEach(level => {
        const res = results.find(r => r.unitId === unit.id && r.bloomLevelId === level.id);
        const val = res ? res.marks.toFixed(1) : '0';
        row.push(val);
        rowTotal += parseFloat(val);
      });
      row.push(rowTotal.toFixed(1));
      return row;
    });

    (doc as any).autoTable({
      head: headers,
      body: data,
      theme: 'grid',
      styles: { font: 'Courier', halign: 'center' },
    });
    
    doc.save(`جدول-${state.subjectName}.pdf`);
  };

  const loadDemoData = () => {
    const demoQuestions: Question[] = [];
    state.units.forEach(u => {
      state.bloomLevels.forEach(l => {
        demoQuestions.push({
          id: Math.random().toString(36).substr(2, 9),
          text: `سؤال تجريبي رقم 1 في [${u.name}] لمستوى [${l.name}]`,
          unitId: u.id,
          bloomLevelId: l.id,
          type: 'objective',
          subType: 'mcq',
          difficulty: 'medium'
        });
        demoQuestions.push({
          id: Math.random().toString(36).substr(2, 9),
          text: `سؤال تجريبي رقم 2 في [${u.name}] لمستوى [${l.name}]`,
          unitId: u.id,
          bloomLevelId: l.id,
          type: 'essay',
          difficulty: 'hard'
        });
      });
    });
    setState(prev => ({ ...prev, questions: [...prev.questions, ...demoQuestions] }));
  };

  const applyModel = (model: QuestionModel) => {
    setState(prev => ({ ...prev, model }));
    setActiveTab('result');
  };

  const exportToExcel = () => {
    const wb = XLSX.utils.book_new();
    const data = state.units.map(unit => {
      const row: any = { 'المحتوى': unit.name };
      state.bloomLevels.forEach(level => {
        const res = results.find(r => r.unitId === unit.id && r.bloomLevelId === level.id);
        row[level.name] = res ? res.marks.toFixed(1) : '0';
      });
      return row;
    });
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'جدول المواصفات');
    XLSX.writeFile(wb, `جدول-${state.subjectName}.xlsx`);
  };

  const totalBloomWeight = state.bloomLevels.reduce((acc, l) => acc + l.weight, 0);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans p-4 md:p-6 pb-12" dir="rtl">
      {/* Header Navigation */}
      <header className="flex flex-col md:flex-row justify-between items-center mb-8 bg-white border-4 border-slate-900 p-5 shadow-bento-sm">
        <div className="flex items-center gap-4 mb-4 md:mb-0 w-full md:w-auto">
          <div className="w-12 h-12 bg-indigo-600 border-2 border-slate-900 flex items-center justify-center shrink-0">
            <Calculator size={24} className="text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900">مُوازن</h1>
            <div className="flex flex-col">
              <p className="text-xs font-bold text-slate-500">نظام {state.subjectName} الذكي</p>
              <p className="text-[9px] font-black text-indigo-600 mt-0.5">تصميم وبرمجة: د.أحمد الغول</p>
            </div>
          </div>
        </div>
        
        <div className="flex flex-wrap gap-3 justify-center">
          <div className="flex bg-slate-100 border-2 border-slate-900 p-1">
            <button 
              onClick={() => setActiveTab('input')}
              className={cn(
                "px-4 py-1.5 text-xs font-black uppercase tracking-widest transition-all",
                activeTab === 'input' ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"
              )}
            >
              المدخلات
            </button>
            <button 
              onClick={() => setActiveTab('result')}
              className={cn(
                "px-4 py-1.5 text-xs font-black uppercase tracking-widest transition-all",
                activeTab === 'result' ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"
              )}
            >
              النتائج
            </button>
            <button 
              onClick={() => setActiveTab('comparison')}
              className={cn(
                "px-4 py-1.5 text-xs font-black uppercase tracking-widest transition-all",
                activeTab === 'comparison' ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"
              )}
            >
              مقارنة النماذج
            </button>
            <button 
              onClick={() => setActiveTab('bank')}
              className={cn(
                "px-4 py-1.5 text-xs font-black uppercase tracking-widest transition-all",
                activeTab === 'bank' ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"
              )}
            >
              بنك الأسئلة
            </button>
            {state.generatedExams.length > 0 && (
              <button 
                onClick={() => setActiveTab('exams')}
                className={cn(
                  "px-4 py-1.5 text-xs font-black uppercase tracking-widest transition-all",
                  activeTab === 'exams' ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"
                )}
              >
                نماذج الاختبار
              </button>
            )}
          </div>
          <button 
            onClick={exportToPDF}
            className="px-4 py-2 bg-indigo-600 text-white text-xs font-black border-2 border-slate-900 shadow-bento-active"
          >
            تصدير PDF
          </button>
        </div>
      </header>

      {/* Main Bento Grid */}
      <AnimatePresence mode="wait">
        {activeTab === 'input' ? (
          <motion.main 
            key="input-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="grid grid-cols-1 md:grid-cols-12 gap-6 flex-grow"
          >
            {/* Subject Configuration Card */}
            <section className="col-span-1 md:col-span-12 bento-card flex flex-col md:flex-row gap-6 items-center justify-between bg-amber-50">
              <div className="flex-1 w-full">
                <label className="block text-[10px] font-black uppercase mb-2 text-slate-500">اسم المادة / الاختبار</label>
                <input 
                  type="text" value={state.subjectName}
                  onChange={(e) => setState(prev => ({ ...prev, subjectName: e.target.value }))}
                  className="bento-input text-lg py-3"
                  placeholder="مثال: الفيزياء - الثاني عشر"
                />
              </div>
              <div className="flex gap-4 w-full md:w-auto">
                <div className="w-32">
                  <label className="block text-[10px] font-black uppercase mb-2 text-slate-500 text-center">الدرجة الكلية</label>
                  <input 
                    type="number" value={state.totalMarks}
                    onChange={(e) => setState(prev => ({ ...prev, totalMarks: Number(e.target.value) }))}
                    className="bento-input text-center"
                  />
                </div>
                <div className="w-32">
                  <label className="block text-[10px] font-black uppercase mb-2 text-slate-500 text-center">عدد الأسئلة</label>
                  <input 
                    type="number" value={state.totalQuestions}
                    onChange={(e) => setState(prev => ({ ...prev, totalQuestions: Number(e.target.value) }))}
                    className="bento-input text-center border-indigo-600"
                  />
                </div>
              </div>
            </section>

            {/* Selection Model Card */}
            <section className="col-span-1 md:col-span-3 bento-card flex flex-col">
              <h2 className="text-xs font-black mb-6 flex items-center gap-2 uppercase tracking-wide">
                <span className="w-2.5 h-2.5 bg-indigo-600"></span> نموذج الأسئلة
              </h2>
              <div className="space-y-4 flex-1">
                {[
                  { id: 'objective', label: 'النموذج الموضوعي', desc: 'توزيع تلقائي لأسئلة الاختيارات' },
                  { id: 'essay', label: 'النموذج المقالي', desc: 'توزيع للاسئلة المقالية والتحليلية' },
                  { id: 'hybrid', label: 'النموذج المختلط', desc: 'توزيع متكافئ بين النوعين' },
                ].map((model) => (
                  <button
                    key={model.id}
                    onClick={() => setState(prev => ({ ...prev, model: model.id as QuestionModel }))}
                    className={cn(
                      "w-full text-right p-4 border-2 transition-all group relative",
                      state.model === model.id 
                        ? "border-slate-900 bg-indigo-50 ring-2 ring-indigo-600 shadow-bento-active" 
                        : "border-slate-200 hover:border-slate-400 grayscale-0"
                    )}
                  >
                    {model.id === 'hybrid' && <span className="absolute top-0 left-0 bg-indigo-600 text-white text-[8px] px-1 font-black">موصى به</span>}
                    <p className="text-sm font-black text-slate-900">{model.label}</p>
                    <p className="text-[10px] font-bold text-slate-500 mt-1">{model.desc}</p>
                  </button>
                ))}
              </div>
              
              {state.model === 'hybrid' && (
                <div className="mt-6 pt-6 border-t-2 border-slate-100">
                  <div className="flex justify-between text-[11px] font-black mb-2">
                    <span>توازن التوزيع</span>
                    <span className="text-indigo-600">{Math.round(state.hybridRatio * 100)}% موضوعي</span>
                  </div>
                  <input 
                    type="range" min="0" max="1" step="0.1" value={state.hybridRatio}
                    onChange={(e) => setState(prev => ({ ...prev, hybridRatio: parseFloat(e.target.value) }))}
                    className="w-full h-2 bg-slate-200 appearance-none cursor-pointer accent-indigo-600 border border-slate-900"
                  />
                </div>
              )}
            </section>

            {/* Units Input Card with Question Count Support */}
            <section className="col-span-1 md:col-span-6 bento-card overflow-hidden flex flex-col">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xs font-black flex items-center gap-2 uppercase tracking-wide">
                  <span className="w-2.5 h-2.5 bg-indigo-600"></span> الوحدات الدراسية لـ ( {state.subjectName} )
                </h2>
                <div className="flex gap-2">
                  <span className="text-[10px] font-black bg-slate-100 border-2 border-slate-900 px-2 py-1">
                    {totalHours} ساعة
                  </span>
                  <span className="text-[10px] font-black bg-indigo-100 border-2 border-slate-900 px-2 py-1 text-indigo-700">
                    {state.totalQuestions} سؤال
                  </span>
                </div>
              </div>
              
              <div className="overflow-auto flex-1 custom-scrollbar">
                <table className="w-full text-sm border-collapse">
                  <thead className="bg-slate-900 text-white text-[10px] font-black sticky top-0 uppercase tracking-widest">
                    <tr>
                      <th className="p-3 border-2 border-slate-900 text-right">المحتوى التعليمي</th>
                      <th className="p-3 border-2 border-slate-900 text-center w-24">الحصص</th>
                      <th className="p-3 border-2 border-slate-900 text-center w-16"></th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-bold">
                    {state.units.map((unit) => (
                      <tr key={unit.id} className="border-b-2 border-slate-100 group">
                        <td className="p-2">
                          <input 
                            type="text" value={unit.name}
                            onChange={(e) => updateUnit(unit.id, 'name', e.target.value)}
                            className="w-full px-2 py-1 bg-transparent border-0 focus:ring-0 font-bold"
                          />
                        </td>
                        <td className="p-2">
                          <input 
                            type="number" value={unit.hours}
                            onChange={(e) => updateUnit(unit.id, 'hours', Number(e.target.value))}
                            className="w-full px-2 py-1 bg-slate-50 border-2 border-slate-200 focus:border-slate-900 text-center font-black"
                          />
                        </td>
                        <td className="p-1 text-center">
                          <button 
                            onClick={() => removeUnit(unit.id)}
                            className="p-2 text-slate-300 hover:text-red-600 transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              <button 
                onClick={addUnit}
                className="mt-4 w-full py-2 border-2 border-dashed border-slate-400 text-slate-400 text-[10px] font-black uppercase tracking-widest hover:border-slate-900 hover:text-slate-900 transition-all font-cairo"
              >
                + إضافة وحدة جديدة لـ {state.subjectName}
              </button>
            </section>

            {/* Bloom Taxonomy Card */}
            <section className="col-span-1 md:col-span-3 bento-card flex flex-col">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xs font-black flex items-center gap-2 uppercase tracking-wide">
                  <span className="w-2.5 h-2.5 bg-indigo-600"></span> الأوزان المعرفية
                </h2>
                <div className={cn(
                  "text-[9px] font-black px-1.5 py-0.5 rounded border border-slate-900",
                  totalBloomWeight === 100 ? "bg-emerald-100" : "bg-red-100"
                )}>
                  المجموع {totalBloomWeight}%
                </div>
              </div>
              
              <div className="space-y-4 flex-1 overflow-auto">
                {state.bloomLevels.map(level => (
                  <div key={level.id} className="relative group p-2 mb-2 bg-slate-50 border-2 border-transparent hover:border-slate-900 transition-all">
                    <div className="flex mb-2 items-center justify-between">
                      <span className="text-[10px] font-black">{level.name}</span>
                      <div className="flex items-center gap-1">
                        <input 
                          type="number" value={level.weight}
                          onChange={(e) => updateBloomWeight(level.id, Number(e.target.value))}
                          className="w-10 text-center bg-transparent text-[10px] font-black focus:ring-0 border-0 p-0"
                        />
                        <span className="text-[10px] font-black">%</span>
                      </div>
                    </div>
                    <div className="overflow-hidden h-2.5 flex bg-white border-2 border-slate-900">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${level.weight}%` }}
                        className="bg-indigo-600"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </motion.main>
        ) : activeTab === 'result' ? (
          <motion.main 
            key="result-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col gap-6"
          >
            {/* Alerts Section - Enhanced with more specificity */}
            <div className="space-y-4">
              {(totalCalculatedMarks > state.totalMarks + 0.1 || 
                totalCalculatedQuestions > state.totalQuestions || 
                totalBloomWeight !== 100 || 
                unitTotals.some(ut => ut.total > state.totalMarks + 0.1)) && (
                <motion.div 
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="bento-card bg-red-600 text-white border-slate-900 shadow-[8px_8px_0px_0px_rgba(15,23,42,1)] p-0 overflow-hidden"
                >
                  <div className="flex flex-col md:flex-row divide-y-2 md:divide-y-0 md:divide-x-2 divide-slate-900 border-b-2 border-slate-900 rtl:divide-x-reverse">
                    <div className="p-4 bg-red-700 flex items-center justify-center shrink-0">
                      <AlertCircle size={32} className="animate-bounce" />
                    </div>
                    <div className="p-6 flex-1 bg-red-600">
                      <h3 className="text-lg font-black uppercase tracking-widest mb-2">تنبيه هام: خلل في موازنة الاختبار</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-black">
                        {totalCalculatedMarks > state.totalMarks + 0.1 && (
                          <div className="bg-red-800/30 p-2 border border-red-400">
                            <p>• إجمالي الدرجات ({totalCalculatedMarks.toFixed(1)}) يتجاوز المحدود ({state.totalMarks})</p>
                          </div>
                        )}
                        {totalCalculatedQuestions > state.totalQuestions && (
                          <div className="bg-red-800/30 p-2 border border-red-400">
                            <p>• إجمالي الأسئلة ({totalCalculatedQuestions}) يتجاوز المحدود ({state.totalQuestions})</p>
                          </div>
                        )}
                        {totalBloomWeight !== 100 && (
                          <div className="bg-red-800/30 p-2 border border-red-400">
                            <p>• أوزان بلوم ({totalBloomWeight}%) لا تساوي 100%</p>
                          </div>
                        )}
                        {unitTotals.filter(ut => ut.total > state.totalMarks + 0.1).map(ut => (
                          <div key={ut.id} className="bg-red-800/30 p-2 border border-red-400">
                            <p>• الوحدة ({ut.name}) تتخطى الدرجة الكلية ({ut.total.toFixed(1)})</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-900 p-3 flex justify-between items-center group">
                    <p className="text-[10px] font-black uppercase text-red-400 group-hover:text-white transition-colors">يرجى مراجعة قيم المدخلات والأوزان النسبية للوحدات ومستويات بلوم.</p>
                    <button 
                      onClick={() => setActiveTab('input')}
                      className="px-6 py-2 bg-red-600 text-white text-[10px] font-black border-2 border-white shadow-[4px_4px_0px_0px_rgba(255,255,255,1)] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-none transition-all"
                    >
                      ضبط المدخلات الآن
                    </button>
                  </div>
                </motion.div>
              )}
              
              {totalHours === 0 && (
                <div className="bento-card bg-amber-50 border-amber-600 flex items-center gap-4">
                  <div className="w-10 h-10 bg-amber-600 border-2 border-slate-900 flex items-center justify-center shrink-0">
                    <Info size={20} className="text-white" />
                  </div>
                  <div className="flex-1">
                    <p className="text-[10px] font-black text-amber-900 uppercase">يجب إضافة ساعات تدريسية للوحدات لبدء الحساب.</p>
                  </div>
                </div>
              )}
            </div>

            <div className="bento-card overflow-x-auto min-h-[500px]">
              <div className="flex flex-col md:flex-row justify-between items-center mb-8 border-b-4 border-slate-900 pb-4 gap-4">
                <div className="flex flex-col">
                  <h2 className="text-xl font-black uppercase tracking-tighter">جدول المواصفات لـ ( {state.subjectName} )</h2>
                  <div className="flex gap-2 items-center mt-1">
                    <span className="text-[8px] font-black uppercase px-2 py-0.5 bg-slate-900 text-white">طريقة التوزيع: {state.model === 'hybrid' ? 'مختلط' : state.model === 'objective' ? 'موضوعي' : 'مقالي'}</span>
                    <span className={cn(
                      "text-[8px] font-black uppercase px-2 py-0.5 border",
                      state.selectedQuestionIds.length >= state.totalQuestions ? "bg-emerald-100 text-emerald-700 border-emerald-600" : "bg-amber-100 text-amber-700 border-amber-600"
                    )}>
                      اكتمال الأسئلة: {state.selectedQuestionIds.length} / {state.totalQuestions}
                    </span>
                  </div>
                </div>
                <div className="flex gap-4">
                  <button onClick={generateThreeModels} className="bento-button bg-purple-600 flex items-center gap-2">
                    <RefreshCw size={16} /> استخراج 3 نماذج
                  </button>
                  <button onClick={exportToExcel} className="bento-button bg-emerald-600">EXCEL</button>
                  <button onClick={exportToPDF} className="bento-button bg-indigo-600">PDF</button>
                </div>
              </div>

              <table className="w-full text-sm text-right border-collapse">
                <thead className="bg-slate-900 text-white text-[11px] font-black uppercase tracking-widest">
                  <tr>
                    <th className="p-4 border-2 border-slate-900 sticky right-0 z-10 bg-slate-900">المحتوى العلمي</th>
                    <th className="p-4 border-2 border-slate-900 text-center">الوزن</th>
                    {state.bloomLevels.map(level => (
                      <th key={level.id} className="p-4 border-2 border-slate-900 text-center">
                        {level.name}
                      </th>
                    ))}
                    <th className="p-4 border-2 border-slate-900 bg-indigo-600">الدرجة</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-black">
                  {state.units.map((unit) => {
                    const rowRIU = results.find(r => r.unitId === unit.id)?.relativeImportance || 0;
                    let rowTotal = 0;
                    return (
                      <tr key={unit.id} className="group hover:bg-slate-50 transition-colors border-b-2 border-slate-900">
                        <td className="p-4 border-2 border-slate-900 sticky right-0 z-10 bg-white group-hover:bg-slate-50 font-cairo">
                          {unit.name}
                        </td>
                        <td className="p-4 border-2 border-slate-900 text-center bg-slate-50">
                          {rowRIU.toFixed(1)}%
                        </td>
                        {state.bloomLevels.map(level => {
                          const res = results.find(r => r.unitId === unit.id && r.bloomLevelId === level.id);
                          const marks = res?.marks || 0;
                          const matchingQuestions = state.questions.filter(q => q.unitId === unit.id && q.bloomLevelId === level.id);
                          const selectedFromCell = matchingQuestions.filter(q => state.selectedQuestionIds.includes(q.id));
                          rowTotal += marks;
                          
                          return (
                            <td key={level.id} className="p-0 border-2 border-slate-900 text-center group/cell">
                              <button 
                                onClick={() => setSelectedCell({ unitId: unit.id, bloomLevelId: level.id })}
                                className="w-full h-full p-4 text-center transition-all hover:bg-slate-900 hover:text-white"
                              >
                                {state.model === 'hybrid' ? (
                                  <div className="space-y-1.5 p-1">
                                    <div className="flex justify-between items-center bg-indigo-100 border border-slate-900 px-1.5 py-0.5 rounded-sm text-[9px] text-slate-900">
                                      <span className="opacity-60 italic">م</span>
                                      <span>{res?.objectiveMarks?.toFixed(1)}</span>
                                    </div>
                                    <div className="flex justify-between items-center bg-amber-100 border border-slate-900 px-1.5 py-0.5 rounded-sm text-[9px] text-slate-900">
                                      <span className="opacity-60 italic">ق</span>
                                      <span>{res?.essayMarks?.toFixed(1)}</span>
                                    </div>
                                    <div className="text-[11px] font-black pt-1 border-t border-slate-200">
                                      {marks.toFixed(1)} د
                                    </div>
                                    <div className={cn(
                                      "text-[9px] mt-1 font-black",
                                      selectedFromCell.length >= (res?.numberOfQuestions || 0) && res?.numberOfQuestions !== 0 ? "text-emerald-500" : "text-indigo-600"
                                    )}>
                                      الأسئلة: {selectedFromCell.length} / {res?.numberOfQuestions || 0}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-col items-center">
                                    <div className="font-black text-xl">{marks.toFixed(1)}</div>
                                    <div className={cn(
                                      "text-[9px] mt-1 font-black",
                                      selectedFromCell.length >= (res?.numberOfQuestions || 0) && res?.numberOfQuestions !== 0 ? "text-emerald-500" : "text-slate-400"
                                    )}>
                                      الأسئلة: {selectedFromCell.length} / {res?.numberOfQuestions || 0}
                                    </div>
                                  </div>
                                )}
                              </button>
                            </td>
                          );
                        })}
                        <td className="p-4 border-2 border-slate-900 bg-indigo-50 font-black text-indigo-900 text-lg text-center">
                          {rowTotal.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </motion.main>
        ) : activeTab === 'bank' ? (
          <motion.main 
            key="bank-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="grid grid-cols-1 md:grid-cols-12 gap-6 flex-grow"
          >
            {/* Add/Edit Question Sidebar */}
            <section className="col-span-1 md:col-span-4 bento-card flex flex-col bg-slate-900 text-white">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                  {editingQuestion ? <Edit3 size={18} /> : <Plus size={18} />} 
                  {editingQuestion ? 'تعديل السؤال' : 'إضافة سؤال جديد'}
                </h2>
                {editingQuestion && (
                  <button 
                    onClick={() => setEditingQuestion(null)}
                    className="text-[10px] font-black underline opacity-60 hover:opacity-100"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const qData: any = {
                    text: fd.get('text') as string,
                    unitId: fd.get('unitId') as string,
                    bloomLevelId: fd.get('bloomLevelId') as string,
                    type: fd.get('type') as any,
                    difficulty: fd.get('difficulty') as any,
                  };

                  if (qData.type === 'objective') {
                    qData.subType = fd.get('subType') as ObjectiveSubType;
                  }

                  if (editingQuestion) {
                    updateQuestion({ ...qData, id: editingQuestion.id });
                  } else {
                    addQuestion(qData);
                  }
                  (e.target as HTMLFormElement).reset();
                  setFormType('objective');
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-[10px] font-black uppercase mb-1.5 opacity-60">نص السؤال</label>
                  <textarea 
                    name="text" 
                    required 
                    defaultValue={editingQuestion?.text || ''}
                    key={editingQuestion?.id || 'new'}
                    className="w-full bg-slate-800 border-2 border-slate-700 p-3 text-sm font-bold min-h-[100px] focus:border-indigo-500 transition-all outline-none" 
                    placeholder="أي الأسئلة التالية تعبر عن..." 
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase mb-1.5 opacity-60">الوحدة</label>
                    <select 
                      name="unitId" 
                      defaultValue={editingQuestion?.unitId || state.units[0]?.id}
                      key={`unit-${editingQuestion?.id || 'new'}`}
                      className="w-full bg-slate-800 border-2 border-slate-700 p-2 text-[10px] font-black focus:border-indigo-500 outline-none"
                    >
                      {state.units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase mb-1.5 opacity-60">المستوى</label>
                    <select 
                      name="bloomLevelId" 
                      defaultValue={editingQuestion?.bloomLevelId || state.bloomLevels[0]?.id}
                      key={`bloom-${editingQuestion?.id || 'new'}`}
                      className="w-full bg-slate-800 border-2 border-slate-700 p-2 text-[10px] font-black focus:border-indigo-500 outline-none"
                    >
                      {state.bloomLevels.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase mb-1.5 opacity-60">النوع</label>
                    <select 
                      name="type" 
                      value={formType}
                      onChange={(e) => setFormType(e.target.value as any)}
                      key={`type-${editingQuestion?.id || 'new'}`}
                      className="w-full bg-slate-800 border-2 border-slate-700 p-2 text-[10px] font-black focus:border-indigo-500 outline-none"
                    >
                      <option value="objective">موضوعي</option>
                      <option value="essay">مقالي</option>
                    </select>
                  </div>
                  {formType === 'objective' ? (
                    <div>
                      <label className="block text-[10px] font-black uppercase mb-1.5 opacity-60">تصنيف الموضوعي</label>
                      <select 
                        name="subType" 
                        defaultValue={editingQuestion?.subType || 'mcq'}
                        key={`subtype-${editingQuestion?.id || 'new'}`}
                        className="w-full bg-slate-800 border-2 border-slate-700 p-2 text-[10px] font-black focus:border-indigo-500 outline-none"
                      >
                        <option value="mcq">اختيار من متعدد</option>
                        <option value="true-false">صح وخطأ</option>
                        <option value="matching">مزاوجة (توصيل)</option>
                        <option value="completion">أكمل</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[10px] font-black uppercase mb-1.5 opacity-60">الصعوبة</label>
                      <select 
                        name="difficulty" 
                        defaultValue={editingQuestion?.difficulty || 'medium'}
                        key={`diff-${editingQuestion?.id || 'new'}`}
                        className="w-full bg-slate-800 border-2 border-slate-700 p-2 text-[10px] font-black focus:border-indigo-500 outline-none"
                      >
                        <option value="easy">سهل</option>
                        <option value="medium">متوسط</option>
                        <option value="hard">صعب</option>
                      </select>
                    </div>
                  )}
                </div>
                {formType === 'objective' && (
                  <div>
                    <label className="block text-[10px] font-black uppercase mb-1.5 opacity-60">الصعوبة</label>
                    <select 
                      name="difficulty" 
                      defaultValue={editingQuestion?.difficulty || 'medium'}
                      key={`diff-obj-${editingQuestion?.id || 'new'}`}
                      className="w-full bg-slate-800 border-2 border-slate-700 p-2 text-[10px] font-black focus:border-indigo-500 outline-none"
                    >
                      <option value="easy">سهل</option>
                      <option value="medium">متوسط</option>
                      <option value="hard">صعب</option>
                    </select>
                  </div>
                )}
                <button type="submit" className={cn(
                  "w-full py-3 text-white font-black text-xs uppercase tracking-widest shadow-bento-active hover:translate-x-[-2px] hover:translate-y-[-2px] transition-all",
                  editingQuestion ? "bg-amber-600" : "bg-indigo-600"
                )}>
                  {editingQuestion ? 'تحديث السؤال' : 'حفظ في البنك'}
                </button>
              </form>
            </section>

            {/* Questions List */}
            <section className="col-span-1 md:col-span-8 bento-card flex flex-col p-0 overflow-hidden">
              <div className="p-6 border-b-4 border-slate-900 bg-white sticky top-0 z-20">
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                    <Layout size={18} /> الأسئلة المحفوظة ({state.questions.length})
                  </h2>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => setShowTrash(!showTrash)}
                      className={cn(
                        "text-[10px] font-black px-3 py-1.5 border-2 border-slate-900 shadow-bento-active hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all flex items-center gap-1.5 relative",
                        showTrash ? "bg-slate-900 text-white" : "bg-white text-slate-900"
                      )}
                    >
                      <History size={14} /> 
                      {showTrash ? 'العودة للبنك' : 'سلة المهملات'}
                      {!showTrash && state.trash.length > 0 && (
                        <span className="absolute -top-1 -left-1 w-2.5 h-2.5 bg-red-600 border-2 border-white rounded-full animate-pulse" />
                      )}
                    </button>
                    {!showTrash && state.questions.length > 0 && (
                      <button 
                        onClick={exportBankToExcel}
                        className="text-[10px] font-black bg-emerald-600 text-white px-3 py-1.5 border-2 border-slate-900 shadow-bento-active hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all flex items-center gap-1.5"
                      >
                        <FileSpreadsheet size={14} /> تصدير البنك (Excel)
                      </button>
                    )}
                    <span className="text-[10px] font-black bg-indigo-100 text-indigo-700 px-2 py-1.5 border border-indigo-600">
                      متوفر {state.questions.length} سؤال
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-auto custom-scrollbar p-6 bg-slate-50">
                <div className="grid grid-cols-1 gap-4">
                  {showTrash ? (
                    state.trash.length === 0 ? (
                      <div className="text-center py-20 border-4 border-dashed border-slate-200">
                        <p className="font-black text-slate-300 uppercase tracking-widest text-xs">سلة المهملات فارغة</p>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between items-center mb-2 px-2">
                          <p className="text-[10px] font-black text-slate-400 uppercase">الأسئلة المحذوفة مؤقتاً</p>
                          <button 
                            onClick={emptyTrash}
                            className="text-[9px] font-black text-red-600 hover:underline uppercase"
                          >
                            تفريغ السلة نهائياً
                          </button>
                        </div>
                        {state.trash.map(q => (
                          <div key={q.id} className="bg-slate-100 border-2 border-slate-300 p-4 shadow-sm flex justify-between items-start gap-4">
                            <div className="flex-1 opacity-60">
                              <div className="flex gap-2 mb-2">
                                <span className="text-[8px] font-black bg-slate-400 text-white px-1 py-0.5 rounded uppercase">
                                  {state.units.find(u => u.id === q.unitId)?.name}
                                </span>
                                <span className="text-[8px] font-black bg-slate-400 text-white px-1 py-0.5 rounded uppercase">
                                  {state.bloomLevels.find(l => l.id === q.bloomLevelId)?.name}
                                </span>
                              </div>
                              <p className="text-sm font-bold text-slate-600 leading-relaxed italic line-through">{q.text}</p>
                            </div>
                            <div className="flex gap-2">
                              <button 
                                onClick={() => restoreQuestion(q.id)}
                                className="p-2 text-indigo-600 hover:bg-indigo-50 transition-all rounded"
                                title="استعادة"
                              >
                                <RotateCcw size={16} />
                              </button>
                              <button 
                                onClick={() => permanentlyDeleteQuestion(q.id)}
                                className="p-2 text-red-600 hover:bg-red-50 transition-all rounded"
                                title="حذف نهائي"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </>
                    )
                  ) : (
                    state.questions.length === 0 ? (
                    <div className="text-center py-20 border-4 border-dashed border-slate-200 flex flex-col items-center justify-center gap-4">
                      <p className="font-black text-slate-300 uppercase tracking-widest">البنك فارغ حالياً</p>
                      <button 
                        onClick={loadDemoData}
                        className="px-4 py-2 bg-indigo-100 text-indigo-600 border-2 border-indigo-600 text-[10px] font-black uppercase hover:bg-indigo-600 hover:text-white transition-all shadow-bento-sm"
                      >
                        تحميل أسئلة تجريبية سريعة
                      </button>
                    </div>
                  ) : (
                    state.questions.map(q => (
                      <div key={q.id} className="bg-white border-2 border-slate-900 p-4 shadow-bento-sm hover:shadow-bento transition-all flex justify-between items-start gap-4">
                        <div className="flex-1">
                          <div className="flex gap-2 mb-2">
                            <span className="text-[8px] font-black bg-slate-900 text-white px-1 py-0.5 rounded uppercase">
                              {state.units.find(u => u.id === q.unitId)?.name}
                            </span>
                            <span className="text-[8px] font-black bg-indigo-600 text-white px-1 py-0.5 rounded uppercase">
                              {state.bloomLevels.find(l => l.id === q.bloomLevelId)?.name}
                            </span>
                            {q.type === 'objective' && q.subType && (
                              <span className="text-[8px] font-black bg-amber-100 text-amber-700 border border-amber-600 px-1 py-0.5 rounded uppercase">
                                {getSubTypeLabel(q.subType)}
                              </span>
                            )}
                            <span className={cn(
                              "text-[8px] font-black px-1 py-0.5 rounded uppercase border",
                              q.difficulty === 'easy' ? "border-emerald-600 text-emerald-600" : 
                              q.difficulty === 'medium' ? "border-amber-600 text-amber-600" : 
                              "border-red-600 text-red-600"
                            )}>
                              {q.difficulty === 'easy' ? 'سهل' : q.difficulty === 'medium' ? 'متوسط' : 'صعب'}
                            </span>
                          </div>
                          {inlineEditingId === q.id ? (
                            <textarea
                              defaultValue={q.text}
                              autoFocus
                              onBlur={(e) => {
                                const newText = e.target.value;
                                if (newText !== q.text) {
                                  updateQuestion({ ...q, text: newText });
                                }
                                setInlineEditingId(null);
                              }}
                              className="w-full bg-slate-50 border-2 border-indigo-500 p-2 text-sm font-bold outline-none"
                              rows={3}
                            />
                          ) : (
                            <p 
                              className="text-sm font-bold text-slate-800 leading-relaxed cursor-pointer hover:text-indigo-600 transition-colors"
                              onClick={() => setInlineEditingId(q.id)}
                            >
                              {q.text}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          {inlineEditingId === q.id ? (
                            <button 
                              onClick={() => setInlineEditingId(null)}
                              className="p-2 text-indigo-600 hover:bg-indigo-50 rounded"
                              title="حفظ"
                            >
                              <Check size={16} />
                            </button>
                          ) : (
                            <>
                              <button 
                                onClick={() => setEditingQuestion(q)}
                                className="p-2 text-slate-300 hover:text-amber-600 transition-colors"
                                title="تعديل تفصيلي"
                              >
                                <Edit3 size={16} />
                              </button>
                              <button 
                                onClick={() => removeQuestion(q.id)}
                                className="p-2 text-slate-300 hover:text-red-600 transition-colors"
                                title="حذف"
                              >
                                <Trash2 size={16} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))
                  )
                )}
              </div>
            </div>
            </section>
          </motion.main>
        ) : activeTab === 'exams' ? (
          <motion.main 
            key="exams-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col gap-8"
          >
            <div className="flex justify-between items-center bg-white border-4 border-slate-900 p-6 shadow-bento-sm">
              <h2 className="text-xl font-black uppercase tracking-tighter">نماذج الاختبار المتكافئة لـ ( {state.subjectName} )</h2>
              <button onClick={generateThreeModels} className="bento-button bg-purple-600 flex items-center gap-2">
                <RefreshCw size={16} /> إعادة توليد النماذج
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {state.generatedExams.map((model, idx) => (
                <div key={model.id} className="bento-card border-slate-900 flex flex-col h-[700px] bg-white">
                  <div className="flex justify-between items-center mb-6 pb-4 border-b-2 border-slate-200">
                    <h3 className="text-lg font-black text-indigo-600">{model.name}</h3>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => setPreviewExamModel(model)}
                        className="p-2 hover:bg-slate-100 rounded text-amber-600"
                        title="معاينة كاملة"
                      >
                        <Eye size={18} />
                      </button>
                      <button 
                        onClick={() => exportExamToPDF(idx)} 
                        className="p-2 hover:bg-slate-100 rounded text-slate-500"
                        title="PDF"
                      >
                        <FileText size={18} />
                      </button>
                      <button 
                        onClick={() => exportExamToWord(idx)} 
                        className="p-2 hover:bg-slate-100 rounded text-indigo-500"
                        title="Word"
                      >
                        <FileDown size={18} />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-auto custom-scrollbar space-y-4">
                    {model.questionIds.length === 0 ? (
                      <div className="text-center py-20 opacity-30 italic text-xs">لا توجد أسئلة كافية في البنك</div>
                    ) : (
                      model.questionIds.map((qid, qIdx) => {
                        const q = state.questions.find(item => item.id === qid);
                        return (
                          <div key={`${model.id}-${qid}-${qIdx}`} className="p-3 border-2 border-slate-100 bg-slate-50 relative group">
                            <span className="absolute -top-2 -right-2 bg-slate-900 text-white text-[8px] font-black w-5 h-5 flex items-center justify-center">
                              {qIdx + 1}
                            </span>
                            <p className="text-[11px] font-bold leading-relaxed">{q?.text}</p>
                            <div className="mt-2 flex gap-1.5 opacity-60">
                              <span className="text-[8px] font-black uppercase">
                                {state.units.find(u => u.id === q?.unitId)?.name}
                              </span>
                              {q?.type === 'objective' && q?.subType && (
                                <span className="text-[8px] font-black uppercase text-amber-700">
                                  {getSubTypeLabel(q.subType)}
                                </span>
                              )}
                              <span className="text-[8px] font-black uppercase text-indigo-600">
                                {state.bloomLevels.find(l => l.id === q?.bloomLevelId)?.name}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="mt-6 pt-4 border-t-2 border-slate-200 flex justify-between items-center">
                    <span className="text-[10px] font-black uppercase text-slate-400">إجمالي: {model.questionIds.length} سؤال</span>
                    <button 
                      onClick={() => {
                        setState(prev => ({ ...prev, selectedQuestionIds: model.questionIds }));
                        setActiveTab('result');
                      }}
                      className="text-[10px] font-black text-indigo-600 underline uppercase"
                    >
                      اعتماد هذا النموذج
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </motion.main>
        ) : (
          <motion.main 
            key="comparison-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="grid grid-cols-1 md:grid-cols-3 gap-6"
          >
            {/* Objective Preview */}
            <div className="bento-card bg-white border-indigo-600 relative overflow-hidden flex flex-col">
               <div className="absolute top-0 right-0 bg-indigo-600 text-white text-[10px] font-black px-4 py-1">النموذج الموضوعي</div>
               <h3 className="text-lg font-black mb-6 mt-4">توزيع الأسئلة الموضوعية</h3>
               <div className="space-y-4 flex-grow">
                 {state.units.map(unit => {
                   const qs = comparisonResults.objective.filter(r => r.unitId === unit.id).reduce((acc, r) => acc + r.numberOfQuestions, 0);
                   return (
                     <div key={unit.id} className="flex justify-between items-center border-b-2 border-slate-100 pb-2">
                       <span className="text-sm font-bold text-slate-700">{unit.name}</span>
                       <span className="bg-slate-900 text-white px-3 py-1 text-xs font-black italic">{qs} سؤال</span>
                     </div>
                   );
                 })}
               </div>
               <button 
                onClick={() => applyModel('objective')}
                className="mt-6 w-full py-3 bg-indigo-600 text-white font-black text-xs uppercase tracking-widest shadow-bento-active hover:translate-x-[-2px] hover:translate-y-[-2px] transition-all"
               >
                اعتماد النموذج الموضوعي
               </button>
            </div>

            {/* Essay Preview */}
            <div className="bento-card bg-white border-amber-600 relative overflow-hidden flex flex-col">
               <div className="absolute top-0 right-0 bg-amber-600 text-white text-[10px] font-black px-4 py-1">النموذج المقالي</div>
               <h3 className="text-lg font-black mb-6 mt-4">توزيع الأسئلة المقالية</h3>
               <div className="space-y-4 flex-grow">
                 {state.units.map(unit => {
                   const qs = comparisonResults.essay.filter(r => r.unitId === unit.id).reduce((acc, r) => acc + r.numberOfQuestions, 0);
                   return (
                     <div key={unit.id} className="flex justify-between items-center border-b-2 border-slate-100 pb-2">
                       <span className="text-sm font-bold text-slate-700">{unit.name}</span>
                       <span className="bg-slate-900 text-white px-3 py-1 text-xs font-black italic">{qs} سؤال</span>
                     </div>
                   );
                 })}
               </div>
               <button 
                onClick={() => applyModel('essay')}
                className="mt-6 w-full py-3 bg-amber-600 text-white font-black text-xs uppercase tracking-widest shadow-bento-active hover:translate-x-[-2px] hover:translate-y-[-2px] transition-all"
               >
                اعتماد النموذج المقالي
               </button>
            </div>

            {/* Hybrid Preview */}
            <div className="bento-card bg-indigo-50 border-slate-900 relative overflow-hidden border-8 flex flex-col">
               <div className="absolute top-0 right-0 bg-slate-900 text-white text-[10px] font-black px-4 py-1">النموذج المختلط (توزيع متكافئ)</div>
               <h3 className="text-lg font-black mb-6 mt-4 text-indigo-700">التوزيع المتكافئ المقترح</h3>
               <div className="space-y-4 flex-grow">
                 {state.units.map(unit => {
                   const oQs = Math.round(comparisonResults.hybrid.filter(r => r.unitId === unit.id).reduce((acc, r) => acc + (r.numberOfQuestions || 0), 0) * state.hybridRatio);
                   const eQs = Math.round(comparisonResults.hybrid.filter(r => r.unitId === unit.id).reduce((acc, r) => acc + (r.numberOfQuestions || 0), 0) * (1 - state.hybridRatio));
                   return (
                     <div key={unit.id} className="flex flex-col border-b-2 border-indigo-200 pb-2 gap-2">
                       <span className="text-sm font-black text-slate-900">{unit.name}</span>
                       <div className="flex gap-2">
                         <span className="bg-indigo-600 text-white px-2 py-0.5 text-[10px] font-black">موضوعي: {oQs}</span>
                         <span className="bg-amber-600 text-white px-2 py-0.5 text-[10px] font-black">مقالي: {eQs}</span>
                       </div>
                     </div>
                   );
                 })}
               </div>
               <button 
                onClick={() => applyModel('hybrid')}
                className="mt-6 w-full py-3 bg-slate-900 text-white font-black text-xs uppercase tracking-widest shadow-bento-active hover:translate-x-[-2px] hover:translate-y-[-2px] transition-all"
               >
                اعتماد النموذج المختلط
               </button>
            </div>
          </motion.main>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {previewExamModel && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewExamModel(null)}
              className="absolute inset-0 bg-slate-900/90 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 50 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 50 }}
              className="relative w-full max-w-4xl bg-white border-4 border-slate-900 shadow-bento-active flex flex-col max-h-[90vh]"
            >
              <div className="p-4 border-b-4 border-slate-900 bg-slate-900 text-white flex justify-between items-center no-print">
                <div className="flex items-center gap-3">
                  <Eye className="text-amber-400" />
                  <h3 className="font-black uppercase tracking-widest text-sm">معاينة ورقة الاختبار: {previewExamModel.name}</h3>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => window.print()}
                    className="flex items-center gap-2 bg-indigo-600 px-4 py-1.5 text-[10px] font-black uppercase border-2 border-white shadow-[2px_2px_0px_0px_rgba(255,255,255,1)]"
                  >
                    <Printer size={14} /> طباعة
                  </button>
                  <button 
                    onClick={() => setPreviewExamModel(null)}
                    className="p-2 hover:bg-white/10"
                  >
                    <X size={24} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-12 bg-white custom-scrollbar print:p-0">
                <div className="max-w-[210mm] mx-auto bg-white min-h-[297mm] shadow-[0_0_50px_rgba(0,0,0,0.1)] p-[20mm] border border-slate-100 flex flex-col print:shadow-none print:border-none print:m-0 print:p-8">
                  {/* Exam Header */}
                  <div className="border-b-4 border-double border-slate-900 pb-8 mb-10 text-center">
                    <div className="flex justify-between items-start mb-6">
                      <div className="text-right space-y-1">
                        <p className="font-black text-sm">وزارة التربية والتعليم</p>
                        <p className="font-black text-sm">مديرية التربية والتعليم</p>
                        <p className="font-black text-sm">مدرسة .........................</p>
                      </div>
                      <div className="text-center space-y-2">
                        <h1 className="text-2xl font-black">{state.subjectName}</h1>
                        <p className="text-sm font-bold bg-slate-100 border border-slate-900 px-3 py-1 inline-block">
                          {previewExamModel.name}
                        </p>
                      </div>
                      <div className="text-left space-y-1">
                        <p className="font-bold text-xs uppercase">العام الدراسي: 2025/2026</p>
                        <p className="font-bold text-xs uppercase">الزمن: ساعتان</p>
                        <p className="font-bold text-xs uppercase">الدرجة الكلية: {state.totalMarks} درجات</p>
                      </div>
                    </div>
                  </div>

                  {/* Questions Section */}
                  <div className="space-y-10 flex-1">
                    {previewExamModel.questionIds.length === 0 ? (
                      <div className="text-center py-40 text-slate-300 italic">لا توجد أسئلة مضافة لهذا النموذج</div>
                    ) : (
                      <div className="space-y-8">
                        <h2 className="text-lg font-black border-b-2 border-slate-900 pb-2 mb-6">أجب عن الأسئلة التالية:</h2>
                        {previewExamModel.questionIds.map((qid, idx) => {
                          const q = state.questions.find(item => item.id === qid);
                          return (
                            <div key={`preview-${qid}-${idx}`} className="group relative">
                              <span className="absolute -right-10 top-0 font-black text-slate-300 group-hover:text-slate-900 transition-colors">
                                {idx + 1}.
                              </span>
                              <div className="bg-slate-50/50 p-4 border border-slate-100 rounded-lg group-hover:bg-white group-hover:border-slate-200 transition-all">
                                <p className="text-lg font-bold leading-relaxed text-slate-900">
                                  {q?.text}
                                </p>
                                <div className="mt-4 flex justify-between items-center opacity-40 no-print">
                                  <div className="flex gap-4">
                                    <span className="text-[8px] font-black uppercase border border-slate-900 px-1">{state.units.find(u => u.id === q?.unitId)?.name}</span>
                                    {q?.type === 'objective' && q?.subType && (
                                      <span className="text-[8px] font-black uppercase border border-slate-900 px-1">{getSubTypeLabel(q.subType)}</span>
                                    )}
                                    <span className="text-[8px] font-black uppercase border border-slate-900 px-1">{state.bloomLevels.find(l => l.id === q?.bloomLevelId)?.name}</span>
                                  </div>
                                  <span className="text-[10px] italic">................................................................ درجة</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Exam Footer */}
                  <div className="mt-20 pt-10 border-t-2 border-slate-100 text-center">
                    <p className="font-black italic opacity-60">" مع تمنياتنا لكم بالنجاح والتوفيق "</p>
                    <div className="mt-10 flex justify-between font-black text-xs">
                      <div>معد الاختبار: ....................</div>
                      <div>مدير المدرسة: ....................</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 bg-slate-50 border-t-4 border-slate-900 flex justify-between items-center no-print">
                <span className="text-xs font-black uppercase text-slate-400">إجمالي الأسئلة: {previewExamModel.questionIds.length}</span>
                <div className="flex gap-4">
                   <button 
                    onClick={() => setPreviewExamModel(null)}
                    className="px-6 py-2 bg-white text-slate-900 text-xs font-black uppercase border-2 border-slate-900 shadow-bento-sm"
                  >
                    إغلاق
                  </button>
                  <button 
                    onClick={() => {
                        setState(prev => ({ ...prev, selectedQuestionIds: previewExamModel.questionIds }));
                        setPreviewExamModel(null);
                        setActiveTab('result');
                    }}
                    className="px-6 py-2 bg-indigo-600 text-white text-xs font-black uppercase border-2 border-slate-900 shadow-bento-active"
                  >
                    اعتماد هذا النموذج
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedCell && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedCell(null)}
              className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl bg-white border-4 border-slate-900 shadow-bento-active flex flex-col max-h-[80vh] overflow-hidden"
            >
              <div className="p-6 border-b-4 border-slate-900 bg-indigo-600 text-white flex justify-between items-center">
                <div>
                  <h3 className="text-lg font-black uppercase tracking-tight">اختيار الأسئلة للاختبار</h3>
                  <p className="text-[10px] font-bold opacity-80">
                    {state.units.find(u => u.id === selectedCell.unitId)?.name} • {state.bloomLevels.find(l => l.id === selectedCell.bloomLevelId)?.name}
                  </p>
                </div>
                <button 
                  onClick={() => setSelectedCell(null)}
                  className="p-2 hover:bg-white/10 transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-auto p-6 bg-slate-50 custom-scrollbar">
                <div className="space-y-4">
                  {state.questions.filter(q => q.unitId === selectedCell.unitId && q.bloomLevelId === selectedCell.bloomLevelId).length === 0 ? (
                    <div className="text-center py-12 border-4 border-dashed border-slate-200">
                      <p className="font-black text-slate-400 uppercase tracking-widest text-xs">لا توجد أسئلة متوفرة في البنك لهذا التصنيف</p>
                      <button 
                        onClick={() => {
                          setSelectedCell(null);
                          setActiveTab('bank');
                        }}
                        className="mt-4 text-[10px] font-black text-indigo-600 underline uppercase"
                      >
                         إضافة أسئلة للبنك
                      </button>
                    </div>
                  ) : (
                    state.questions
                      .filter(q => q.unitId === selectedCell.unitId && q.bloomLevelId === selectedCell.bloomLevelId)
                      .map(q => {
                        const isSelected = state.selectedQuestionIds.includes(q.id);
                        return (
                          <div 
                            key={q.id} 
                            onClick={() => toggleQuestionSelection(q.id)}
                            className={cn(
                              "bg-white border-2 p-4 shadow-bento-sm hover:shadow-bento transition-all flex justify-between items-center cursor-pointer group",
                              isSelected ? "border-emerald-600 bg-emerald-50" : "border-slate-900"
                            )}
                          >
                            <div className="flex-1">
                              <p className="text-sm font-bold text-slate-800 leading-relaxed">{q.text}</p>
                              <div className="flex gap-2 mt-2">
                                <span className="text-[8px] font-black px-1.5 py-0.5 rounded uppercase border-slate-900 border">
                                  {q.type === 'objective' ? 'موضوعي' : 'مقالي'}
                                </span>
                                {q.type === 'objective' && q.subType && (
                                  <span className="text-[8px] font-black px-1.5 py-0.5 rounded uppercase border-amber-600 text-amber-700 border">
                                    {getSubTypeLabel(q.subType)}
                                  </span>
                                )}
                                <span className={cn(
                                  "text-[8px] font-black px-1.5 py-0.5 rounded uppercase border",
                                  q.difficulty === 'easy' ? "border-emerald-600 text-emerald-600" : 
                                  q.difficulty === 'medium' ? "border-amber-600 text-amber-600" : 
                                  "border-red-600 text-red-600"
                                )}>
                                  {q.difficulty === 'easy' ? 'سهل' : q.difficulty === 'medium' ? 'متوسط' : 'صعب'}
                                </span>
                              </div>
                            </div>
                            <div className={cn(
                              "w-8 h-8 border-2 border-slate-900 flex items-center justify-center transition-all shadow-bento-sm shrink-0",
                              isSelected ? "bg-emerald-600 text-white" : "bg-white group-hover:bg-slate-100"
                            )}>
                              {isSelected && <Check size={16} />}
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>

              <div className="p-6 border-t-4 border-slate-900 bg-white flex justify-between items-center">
                <div className="text-[10px] font-black uppercase text-slate-500">
                  تم اختيار {state.questions.filter(q => q.unitId === selectedCell.unitId && q.bloomLevelId === selectedCell.bloomLevelId && state.selectedQuestionIds.includes(q.id)).length} سؤال
                </div>
                <button 
                  onClick={() => setSelectedCell(null)}
                  className="px-6 py-2 bg-slate-900 text-white text-xs font-black uppercase tracking-widest shadow-bento-active"
                >
                  إغلاق
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer Strip */}
      <footer className="mt-auto flex flex-col gap-4 border-t-2 border-slate-200 pt-8">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] font-black uppercase text-slate-400 tracking-widest opacity-80">
          <div className="flex gap-6">
            <span>نظام {state.subjectName}</span>
            <span>الحالة: متزن</span>
          </div>
          <div className="flex items-center gap-4">
            <span>© 2026 جميع الحقوق محفوظة</span>
            <div className="flex items-center gap-2">
              <span>مُوازن V2.6</span>
              <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse border border-slate-900"></div>
            </div>
          </div>
        </div>
        <div className="bg-slate-900 text-white p-4 text-center border-2 border-slate-900 shadow-bento-sm">
          <p className="text-xs font-black tracking-tight">
            تصميم وبرمجة: دكتور. أحمد حمدي عاشور الغول
          </p>
          <p className="text-[10px] font-bold opacity-60 mt-1">
            دكتوراه في علم النفس التربوي وخبير مايكروسوفت لتكنولوجيا المعلومات
          </p>
        </div>
      </footer>
    </div>
  );
}
