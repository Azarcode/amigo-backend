import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { EducationService } from '../application/education.service.js';
import {
  CreateBranchDto,
  CreateCollegeDto,
  CreateCourseDto,
  CreateFeeStructureDto,
  UpdateCollegeDto,
  UpdateCourseDto,
  UpdateFeeStructureDto,
} from './dtos/college-course.dtos.js';
import {
  DeleteFeePaymentDto,
  RecordAmigoFeePaymentDto,
  RecordCollegeFeePaymentDto,
  SetAmigoFeeStructureDto,
  SetCollegeFeeStructureDto,
} from './dtos/fee-management.dtos.js';
import {
  AddAgentCommissionDto,
  ApproveExpenseDto,
  CreateAgentDto,
  CreateCourierDto,
  CreateEmployeeDto,
  CreateExpenseDto,
  CreateNotificationDto,
  CreateVisitorDto,
  GeneratePayrollDto,
  PaySalaryDto,
  QueryNotificationsDto,
  RecordAgentPaymentDto,
  RecordAttendanceDto,
  UpdateCourierStatusDto,
  UpdateEmployeeDto,
  UpdateNotificationDto,
  UpdateVisitorStatusDto,
} from './dtos/operation-dtos.js';

@Controller('education')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EducationController {
  constructor(private readonly educationService: EducationService) {}

  // ==========================================================================
  // DASHBOARD & REPORTS
  // ==========================================================================

  @Get('dashboard/stats')
  getDashboardStats(
    @Query('branch') branch?: string,
    @Query('academicYear') academicYear?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('counsellorId') counsellorId?: string,
    @Query('sector') sector?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getEducationDashboardStats(
      { branch, academicYear, startDate, endDate, counsellorId, sector },
      user,
    );
  }

  @Get('reports')
  getReports(
    @Query('branch') branch?: string,
    @Query('academicYear') academicYear?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('counsellorId') counsellorId?: string,
    @Query('paymentFrom') paymentFrom?: string,
    @Query('paymentTo') paymentTo?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getReports(
      { branch, academicYear, startDate, endDate, counsellorId, paymentFrom, paymentTo },
      user,
    );
  }

  // ==========================================================================
  // COLLEGES & COURSES & BRANCHES
  // ==========================================================================

  @Get('colleges')
  getColleges(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.educationService.getColleges({ search, status, page, limit });
  }

  @Get('colleges/:id')
  getCollegeById(@Param('id') id: string) {
    return this.educationService.getCollegeById(id);
  }

  @Post('colleges')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.CREATED)
  createCollege(@Body() dto: CreateCollegeDto) {
    return this.educationService.createCollege(dto);
  }

  @Patch('colleges/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  updateCollege(@Param('id') id: string, @Body() dto: UpdateCollegeDto) {
    return this.educationService.updateCollege(id, dto);
  }

  @Delete('colleges/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  deleteCollege(@Param('id') id: string) {
    return this.educationService.deleteCollege(id);
  }

  @Get('courses')
  getCourses(
    @Query('search') search?: string,
    @Query('stream') stream?: string,
    @Query('status') status?: string,
  ) {
    return this.educationService.getCourses({ search, stream, status });
  }

  @Post('courses')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.CREATED)
  createCourse(@Body() dto: CreateCourseDto) {
    return this.educationService.createCourse(dto);
  }

  @Patch('courses/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto) {
    return this.educationService.updateCourse(id, dto);
  }

  @Delete('courses/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  deleteCourse(@Param('id') id: string) {
    return this.educationService.deleteCourse(id);
  }

  @Get('branches')
  getBranches(@CurrentUser() user: SafeUser) {
    return this.educationService.getBranches(user);
  }

  @Post('branches')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  createBranch(@Body() dto: CreateBranchDto) {
    return this.educationService.createBranch(dto);
  }

  @Patch('branches/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  updateBranch(@Param('id') id: string, @Body() dto: Partial<CreateBranchDto>) {
    return this.educationService.updateBranch(id, dto);
  }

  // ==========================================================================
  // COLLEGE FEE STRUCTURES (Requirement 8)
  // ==========================================================================

  @Get('fee-structures')
  getFeeStructures(
    @Query('collegeId') collegeId?: string,
    @Query('courseId') courseId?: string,
    @Query('academicYear') academicYear?: string,
  ) {
    return this.educationService.getFeeStructures({ collegeId, courseId, academicYear });
  }

  @Post('fee-structures')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.CREATED)
  createFeeStructure(
    @Body() dto: CreateFeeStructureDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.createFeeStructure(dto, user.id);
  }

  @Patch('fee-structures/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  updateFeeStructure(
    @Param('id') id: string,
    @Body() dto: UpdateFeeStructureDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateFeeStructure(id, dto, user.id);
  }

  @Delete('fee-structures/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  deleteFeeStructure(@Param('id') id: string) {
    return this.educationService.deleteFeeStructure(id);
  }

  // ==========================================================================
  // ADMISSIONS MANAGEMENT (Requirement 6)
  // ==========================================================================

  @Get('admissions')
  getAdmissions(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
    @Query('academicYear') academicYear?: string,
    @Query('college') college?: string,
    @Query('course') course?: string,
    @Query('branch') branch?: string,
    @Query('search') search?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getAdmissions(
      {
        page,
        limit,
        status,
        academicYear,
        college,
        course,
        branch,
        search,
      },
      user,
    );
  }

  @Patch('admissions/:id/status')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  updateAdmissionStatus(
    @Param('id') id: string,
    @Body('status') status: string,
    @Body('remarks') remarks: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateAdmissionStatus(id, status, remarks, user);
  }

  // ==========================================================================
  // AMIGO FEE MANAGEMENT (Requirement 7.A - strictly separated)
  // ==========================================================================

  @Get('fees/amigo')
  getAmigoFees(
    @Query('search') search: string,
    @Query('status') status: string,
    @Query('branch') branch: string,
    @Query('page') page: number,
    @Query('limit') limit: number,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.getAmigoFees({ search, status, branch, page, limit }, user);
  }

  @Get('fees/amigo/:studentId')
  getAmigoFeeByStudentId(
    @Param('studentId') studentId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.getAmigoFeeByStudentId(studentId, user);
  }

  @Post('fees/amigo/:studentId/structure')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  setAmigoFeeStructure(
    @Param('studentId') studentId: string,
    @Body() dto: SetAmigoFeeStructureDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.setAmigoFeeStructure(studentId, dto, user);
  }

  @Post('fees/amigo/:studentId/payments')
  @HttpCode(HttpStatus.CREATED)
  recordAmigoFeePayment(
    @Param('studentId') studentId: string,
    @Body() dto: RecordAmigoFeePaymentDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.recordAmigoFeePayment(studentId, dto, user);
  }

  @Delete('fees/amigo/payments/:paymentId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  deleteAmigoFeePayment(
    @Param('paymentId') paymentId: string,
    @Body() dto: DeleteFeePaymentDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.deleteAmigoFeePayment(paymentId, dto.reason, user);
  }

  // ==========================================================================
  // COLLEGE FEE MANAGEMENT (Requirement 7.B - strictly separated)
  // ==========================================================================

  @Get('fees/college')
  getCollegeFees(
    @Query('search') search: string,
    @Query('collegeId') collegeId: string,
    @Query('status') status: string,
    @Query('branch') branch: string,
    @Query('page') page: number,
    @Query('limit') limit: number,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.getCollegeFees(
      { search, collegeId, status, branch, page, limit },
      user,
    );
  }

  @Get('fees/college/:studentId')
  getCollegeFeeByStudentId(
    @Param('studentId') studentId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.getCollegeFeeByStudentId(studentId, user);
  }

  @Post('fees/college/:studentId/structure')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  setCollegeFeeStructure(
    @Param('studentId') studentId: string,
    @Body() dto: SetCollegeFeeStructureDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.setCollegeFeeStructure(studentId, dto, user);
  }

  @Post('fees/college/:studentId/payments')
  @HttpCode(HttpStatus.CREATED)
  recordCollegeFeePayment(
    @Param('studentId') studentId: string,
    @Body() dto: RecordCollegeFeePaymentDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.recordCollegeFeePayment(studentId, dto, user);
  }

  @Delete('fees/college/payments/:paymentId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  deleteCollegeFeePayment(
    @Param('paymentId') paymentId: string,
    @Body() dto: DeleteFeePaymentDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.deleteCollegeFeePayment(paymentId, dto.reason, user);
  }

  // ==========================================================================
  // AGENT MANAGEMENT (Requirement 9)
  // ==========================================================================

  @Get('agents')
  getAgents(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getAgents({ search, status, branch }, user);
  }

  @Get('agents/:id')
  getAgentById(@Param('id') id: string, @CurrentUser() user?: SafeUser) {
    return this.educationService.getAgentById(id, user);
  }

  @Get('agents/:id/associated-records')
  getAgentAssociatedRecords(
    @Param('id') id: string,
    @Query('sector') sector?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getAgentAssociatedRecords(id, sector, user);
  }

  @Post('agents')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @HttpCode(HttpStatus.CREATED)
  createAgent(@Body() dto: CreateAgentDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createAgent(dto, user);
  }

  @Patch('agents/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  updateAgent(
    @Param('id') id: string,
    @Body() dto: Partial<CreateAgentDto>,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateAgent(id, dto, user);
  }

  @Post('agents/:id/commissions')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.CREATED)
  addAgentCommission(
    @Param('id') id: string,
    @Body() dto: AddAgentCommissionDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.addAgentCommission(id, dto, user);
  }

  @Post('agents/:id/payments')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.CREATED)
  recordAgentPayment(
    @Param('id') id: string,
    @Body() dto: RecordAgentPaymentDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.recordAgentPayment(id, dto, user);
  }

  @Delete('agents/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteAgent(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.deleteAgent(id, user);
  }

  @Delete('agents/:id/commissions/:commissionId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  deleteAgentCommission(
    @Param('id') id: string,
    @Param('commissionId') commissionId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.deleteAgentCommission(id, commissionId, user);
  }

  @Delete('agents/:id/payments/:paymentId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  deleteAgentPayment(
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.deleteAgentPayment(id, paymentId, user);
  }

  // ==========================================================================
  // COURIER MANAGEMENT (Requirement 11)
  // ==========================================================================

  @Get('couriers')
  getCouriers(
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.educationService.getCouriers({ status, search });
  }

  @Post('couriers')
  @HttpCode(HttpStatus.CREATED)
  createCourier(@Body() dto: CreateCourierDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createCourier(dto, user.id);
  }

  @Patch('couriers/:id/status')
  updateCourierStatus(@Param('id') id: string, @Body() dto: UpdateCourierStatusDto) {
    return this.educationService.updateCourierStatus(id, dto);
  }

  @Delete('couriers/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  deleteCourier(@Param('id') id: string) {
    return this.educationService.deleteCourier(id);
  }

  // ==========================================================================
  // NOTIFICATIONS & REMINDERS (Requirement 12)
  // ==========================================================================

  @Get('notifications')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  getNotifications(
    @Query() query: QueryNotificationsDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.getNotifications(query, user);
  }

  @Post('notifications')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @HttpCode(HttpStatus.CREATED)
  createNotification(@Body() dto: CreateNotificationDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createNotification(dto, user);
  }

  @Patch('notifications/:id/complete')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  completeNotification(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.completeNotification(id, user);
  }

  @Patch('notifications/:id/reopen')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  reopenNotification(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.reopenNotification(id, user);
  }

  @Patch('notifications/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  updateNotification(
    @Param('id') id: string,
    @Body() dto: UpdateNotificationDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateNotification(id, dto, user);
  }

  @Delete('notifications/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  deleteNotification(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.deleteNotification(id, user);
  }

  // ==========================================================================
  // OFFICE REGISTRATION / VISITORS (Requirement 13)
  // ==========================================================================

  @Get('visitors')
  getVisitors(
    @Query('status') status?: string,
    @Query('branch') branch?: string,
    @Query('search') search?: string,
    @Query('sector') sector?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getVisitors({ status, branch, search, sector }, user);
  }

  @Post('visitors')
  @HttpCode(HttpStatus.CREATED)
  createVisitor(@Body() dto: CreateVisitorDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createVisitor(dto, user);
  }

  @Patch('visitors/:id/status')
  updateVisitorStatus(
    @Param('id') id: string,
    @Body() dto: UpdateVisitorStatusDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateVisitorStatus(id, dto, user);
  }

  @Delete('visitors/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  deleteVisitor(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.deleteVisitor(id, user);
  }

  // ==========================================================================
  // HR & EMPLOYEE MANAGEMENT (Requirement 14)
  // ==========================================================================

  @Get('hr/employees')
  getEmployees(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('department') department?: string,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getEmployees({ search, status, department, branch }, user);
  }

  @Get('hr/employees/:id')
  getEmployeeById(@Param('id') id: string, @CurrentUser() user?: SafeUser) {
    return this.educationService.getEmployeeById(id, user);
  }

  @Post('hr/employees')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.CREATED)
  createEmployee(@Body() dto: CreateEmployeeDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createEmployee(dto, user);
  }

  @Patch('hr/employees/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  updateEmployee(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateHrEmployee(id, dto, user);
  }

  @Post('hr/attendance')
  recordAttendance(@Body() dto: RecordAttendanceDto, @CurrentUser() user: SafeUser) {
    return this.educationService.recordAttendance(dto, user);
  }

  @Get('hr/attendance')
  getAttendance(
    @Query('month') month?: string,
    @Query('employeeId') employeeId?: string,
    @Query('date') date?: string,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getAttendance({ month, employeeId, date, branch }, user);
  }

  @Get('hr/payroll')
  getPayrolls(
    @Query('month') month?: string,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getPayrolls(month, branch, user);
  }

  @Post('hr/payroll/generate')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  generatePayroll(
    @Body() dto: GeneratePayrollDto,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.generatePayroll(dto, branch, user);
  }

  @Patch('hr/payroll/:id/pay')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  paySalary(
    @Param('id') id: string,
    @Body() dto: PaySalaryDto,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.paySalary(id, dto, user);
  }

  @Delete('hr/employees/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteHrEmployee(@Param('id') id: string, @CurrentUser() user?: SafeUser) {
    return this.educationService.deleteHrEmployee(id, user);
  }

  @Delete('hr/payroll/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  deletePayrollRecord(@Param('id') id: string, @CurrentUser() user?: SafeUser) {
    return this.educationService.deletePayrollRecord(id, user);
  }

  // ==========================================================================
  // EXPENSES (Requirement 15)
  // ==========================================================================

  @Get('expenses')
  getExpenses(
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getExpenses({ category, status, branch }, user);
  }

  @Post('expenses')
  @HttpCode(HttpStatus.CREATED)
  createExpense(@Body() dto: CreateExpenseDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createExpense(dto, user);
  }

  @Patch('expenses/:id/approve')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  approveExpense(
    @Param('id') id: string,
    @Body() dto: ApproveExpenseDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.approveExpense(id, dto, user);
  }

  @Delete('expenses/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  deleteExpense(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.deleteExpense(id, user);
  }
}
