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
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequireFeature } from '../../../common/decorators/require-feature.decorator.js';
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
  AddAgentCommissionDto,
  AddBatchStudentsDto,
  ApproveExpenseDto,
  CreateAgentDto,
  CreateBatchMovementDto,
  CreateDispatchGroupDto,
  CreateDocumentBatchDto,
  CreateEmployeeDto,
  CreateExpenseDto,
  CreateNotificationDto,
  CreateVisitorDto,
  GeneratePayrollDto,
  PaySalaryDto,
  QueryNotificationsDto,
  RecordAgentPaymentDto,
  RecordAttendanceDto,
  UpdateBatchMovementDto,
  UpdateBatchStudentDocumentsDto,
  UpdateDispatchGroupDto,
  UpdateDispatchGroupStatusDto,
  UpdateDocumentBatchDto,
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
  @RequireFeature('reports')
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
  @RequireFeature('fees', 'students', 'leads')
  getColleges(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.educationService.getColleges({ search, status, page, limit });
  }

  @Get('colleges/:id')
  @RequireFeature('fees', 'students', 'leads')
  getCollegeById(@Param('id') id: string) {
    return this.educationService.getCollegeById(id);
  }

  @Post('colleges')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('fees')
  @HttpCode(HttpStatus.CREATED)
  createCollege(@Body() dto: CreateCollegeDto) {
    return this.educationService.createCollege(dto);
  }

  @Patch('colleges/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('fees')
  updateCollege(@Param('id') id: string, @Body() dto: UpdateCollegeDto) {
    return this.educationService.updateCollege(id, dto);
  }

  @Delete('colleges/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @RequireFeature('fees')
  deleteCollege(@Param('id') id: string) {
    return this.educationService.deleteCollege(id);
  }

  @Get('courses')
  @RequireFeature('fees', 'students', 'leads')
  getCourses(
    @Query('search') search?: string,
    @Query('stream') stream?: string,
    @Query('status') status?: string,
  ) {
    return this.educationService.getCourses({ search, stream, status });
  }

  @Post('courses')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('fees')
  @HttpCode(HttpStatus.CREATED)
  createCourse(@Body() dto: CreateCourseDto) {
    return this.educationService.createCourse(dto);
  }

  @Patch('courses/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('fees')
  updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto) {
    return this.educationService.updateCourse(id, dto);
  }

  @Delete('courses/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @RequireFeature('fees')
  deleteCourse(@Param('id') id: string) {
    return this.educationService.deleteCourse(id);
  }

  @Get('branches')
  getBranches(@CurrentUser() user: SafeUser) {
    return this.educationService.getBranches(user);
  }

  @Get('academic-years')
  getAcademicYears() {
    return this.educationService.getAcademicYears();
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
  @RequireFeature('fees', 'students')
  getFeeStructures(
    @Query('collegeId') collegeId?: string,
    @Query('courseId') courseId?: string,
    @Query('academicYear') academicYear?: string,
  ) {
    return this.educationService.getFeeStructures({ collegeId, courseId, academicYear });
  }

  @Get('fee-ledger')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('fees')
  getFeeLedger(
    @Query('branch') branch?: string,
    @Query('college') college?: string,
    @Query('student') student?: string,
    @Query('course') course?: string,
    @Query('academicYear') academicYear?: string,
    @Query('paymentFrom') paymentFrom?: string | string[],
    @Query('paymentTo') paymentTo?: string | string[],
    @Query('paymentStatus') paymentStatus?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getFeeLedger(
      { branch, college, student, course, academicYear, paymentFrom, paymentTo, paymentStatus },
      user,
    );
  }

  @Get('fee-tracking')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('fees')
  getFeeTracking(
    @Query('branch') branch?: string,
    @Query('college') college?: string,
    @Query('course') course?: string,
    @Query('academicYear') academicYear?: string,
    @Query('student') student?: string,
    @Query('paymentStatus') paymentStatus?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getFeeTracking(
      { branch, college, course, academicYear, student, paymentStatus },
      user,
    );
  }

  @Post('fee-structures')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('fees')
  @HttpCode(HttpStatus.CREATED)
  createFeeStructure(
    @Body() dto: CreateFeeStructureDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.createFeeStructure(dto, user.id);
  }

  @Patch('fee-structures/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('fees')
  updateFeeStructure(
    @Param('id') id: string,
    @Body() dto: UpdateFeeStructureDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateFeeStructure(id, dto, user.id);
  }

  @Delete('fee-structures/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @RequireFeature('fees')
  deleteFeeStructure(@Param('id') id: string) {
    return this.educationService.deleteFeeStructure(id);
  }

  // ==========================================================================
  // ADMISSIONS MANAGEMENT (Requirement 6)
  // ==========================================================================

  @Get('admissions')
  @RequireFeature('students')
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
  @RequireFeature('students')
  updateAdmissionStatus(
    @Param('id') id: string,
    @Body('status') status: string,
    @Body('remarks') remarks: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateAdmissionStatus(id, status, remarks, user);
  }

  // ==========================================================================
  // AGENT MANAGEMENT (Requirement 9)
  // ==========================================================================

  @Get('agents')
  @RequireFeature('agents', 'leads', 'students')
  getAgents(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getAgents({ search, status, branch }, user);
  }

  @Get('agents/:id')
  @RequireFeature('agents')
  getAgentById(@Param('id') id: string, @CurrentUser() user?: SafeUser) {
    return this.educationService.getAgentById(id, user);
  }

  @Get('agents/:id/associated-records')
  @RequireFeature('agents')
  getAgentAssociatedRecords(
    @Param('id') id: string,
    @Query('sector') sector?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getAgentAssociatedRecords(id, sector, user);
  }

  @Post('agents')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequireFeature('agents')
  @HttpCode(HttpStatus.CREATED)
  createAgent(@Body() dto: CreateAgentDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createAgent(dto, user);
  }

  @Patch('agents/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('agents')
  updateAgent(
    @Param('id') id: string,
    @Body() dto: Partial<CreateAgentDto>,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateAgent(id, dto, user);
  }

  @Post('agents/:id/commissions')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('agents')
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
  @RequireFeature('agents')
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
  @RequireFeature('agents')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteAgent(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.deleteAgent(id, user);
  }

  @Delete('agents/:id/commissions/:commissionId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('agents')
  deleteAgentCommission(
    @Param('id') id: string,
    @Param('commissionId') commissionId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.deleteAgentCommission(id, commissionId, user);
  }

  @Delete('agents/:id/payments/:paymentId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('agents')
  deleteAgentPayment(
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.deleteAgentPayment(id, paymentId, user);
  }

  // ==========================================================================
  // BATCH-BASED DOCUMENT TRACKING MANAGEMENT
  // ==========================================================================

  @Get('document-batches/students/search')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  searchStudentsForDocumentBatch(
    @Query('q') q?: string,
    @Query('batchId') batchId?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.searchStudentsForDocumentBatch(q, batchId, user!);
  }

  @Post('document-batches/upload-file')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadDocumentBatchFile(
    @UploadedFile() file: any,
    @Body('batchId') batchId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.uploadDocumentBatchFile(file, batchId, user);
  }

  @Get('document-batches/files/view')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  async viewDocumentBatchFile(
    @Query('key') key: string,
    @CurrentUser() user: SafeUser,
    @Res() res: Response,
  ) {
    const fileStream = await this.educationService.getDocumentBatchFileStream(key, user);
    res.setHeader('Content-Type', fileStream.contentType || 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (fileStream.contentLength) {
      res.setHeader('Content-Length', String(fileStream.contentLength));
    }
    fileStream.stream.pipe(res);
  }

  @Get('document-batches')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  getDocumentBatches(
    @Query('branch') branch?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getDocumentBatches({ branch, status, search }, user!);
  }

  @Get('document-batches/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  getDocumentBatchById(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.getDocumentBatchById(id, user);
  }

  @Post('document-batches')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  @HttpCode(HttpStatus.CREATED)
  createDocumentBatch(@Body() dto: CreateDocumentBatchDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createDocumentBatch(dto, user);
  }

  @Patch('document-batches/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  updateDocumentBatch(
    @Param('id') id: string,
    @Body() dto: UpdateDocumentBatchDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateDocumentBatch(id, dto, user);
  }

  @Delete('document-batches/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequireFeature('document_tracking')
  deleteDocumentBatch(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.deleteDocumentBatch(id, user);
  }

  @Post('document-batches/:id/students')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  @HttpCode(HttpStatus.CREATED)
  addStudentsToDocumentBatch(
    @Param('id') id: string,
    @Body() dto: AddBatchStudentsDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.addStudentsToDocumentBatch(id, dto, user);
  }

  @Patch('document-batches/:id/students/:batchStudentId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  updateBatchStudentDocuments(
    @Param('id') id: string,
    @Param('batchStudentId') batchStudentId: string,
    @Body() dto: UpdateBatchStudentDocumentsDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateBatchStudentDocuments(id, batchStudentId, dto, user);
  }

  @Delete('document-batches/:id/students/:batchStudentId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  removeStudentFromDocumentBatch(
    @Param('id') id: string,
    @Param('batchStudentId') batchStudentId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.removeStudentFromDocumentBatch(id, batchStudentId, user);
  }

  @Post('document-batches/:id/dispatch-groups')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  @HttpCode(HttpStatus.CREATED)
  createDispatchGroup(
    @Param('id') id: string,
    @Body() dto: CreateDispatchGroupDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.createDispatchGroup(id, dto, user);
  }

  @Patch('document-batches/:id/dispatch-groups/:groupId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  updateDispatchGroup(
    @Param('id') id: string,
    @Param('groupId') groupId: string,
    @Body() dto: UpdateDispatchGroupDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateDispatchGroup(id, groupId, dto, user);
  }

  @Patch('document-batches/:id/dispatch-groups/:groupId/status')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  updateDispatchGroupStatus(
    @Param('id') id: string,
    @Param('groupId') groupId: string,
    @Body() dto: UpdateDispatchGroupStatusDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateDispatchGroupStatus(id, groupId, dto, user);
  }

  @Delete('document-batches/:id/dispatch-groups/:groupId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequireFeature('document_tracking')
  deleteDispatchGroup(
    @Param('id') id: string,
    @Param('groupId') groupId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.deleteDispatchGroup(id, groupId, user);
  }

  @Post('document-batches/:id/movements')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  @HttpCode(HttpStatus.CREATED)
  createBatchMovement(
    @Param('id') id: string,
    @Body() dto: CreateBatchMovementDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.createBatchMovement(id, dto, user);
  }

  @Patch('document-batches/:id/movements/:movementId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('document_tracking')
  updateBatchMovement(
    @Param('id') id: string,
    @Param('movementId') movementId: string,
    @Body() dto: UpdateBatchMovementDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateBatchMovement(id, movementId, dto, user);
  }

  // ==========================================================================
  // NOTIFICATIONS & REMINDERS (Requirement 12)
  // ==========================================================================

  @Get('notifications')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('notifications')
  getNotifications(
    @Query() query: QueryNotificationsDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.getNotifications(query, user);
  }

  @Post('notifications')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('notifications')
  @HttpCode(HttpStatus.CREATED)
  createNotification(@Body() dto: CreateNotificationDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createNotification(dto, user);
  }

  @Patch('notifications/:id/complete')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('notifications')
  completeNotification(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.completeNotification(id, user);
  }

  @Patch('notifications/:id/reopen')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('notifications')
  reopenNotification(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.reopenNotification(id, user);
  }

  @Patch('notifications/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('notifications')
  updateNotification(
    @Param('id') id: string,
    @Body() dto: UpdateNotificationDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateNotification(id, dto, user);
  }

  @Delete('notifications/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequireFeature('notifications')
  deleteNotification(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.deleteNotification(id, user);
  }

  // ==========================================================================
  // OFFICE REGISTRATION / VISITORS (Requirement 13)
  // ==========================================================================

  @Get('visitors')
  @RequireFeature('office_reception')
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
  @RequireFeature('office_reception')
  @HttpCode(HttpStatus.CREATED)
  createVisitor(@Body() dto: CreateVisitorDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createVisitor(dto, user);
  }

  @Patch('visitors/:id/status')
  @RequireFeature('office_reception')
  updateVisitorStatus(
    @Param('id') id: string,
    @Body() dto: UpdateVisitorStatusDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateVisitorStatus(id, dto, user);
  }

  @Delete('visitors/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @RequireFeature('office_reception')
  deleteVisitor(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.deleteVisitor(id, user);
  }

  // ==========================================================================
  // HR & EMPLOYEE MANAGEMENT (Requirement 14)
  // ==========================================================================

  @Get('hr/employees')
  @RequireFeature('hr', 'office_reception')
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
  @RequireFeature('hr')
  getEmployeeById(@Param('id') id: string, @CurrentUser() user?: SafeUser) {
    return this.educationService.getEmployeeById(id, user);
  }

  @Post('hr/employees')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('hr')
  @HttpCode(HttpStatus.CREATED)
  createEmployee(@Body() dto: CreateEmployeeDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createEmployee(dto, user);
  }

  @Patch('hr/employees/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('hr')
  updateEmployee(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.updateHrEmployee(id, dto, user);
  }

  @Post('hr/attendance')
  @RequireFeature('hr')
  recordAttendance(@Body() dto: RecordAttendanceDto, @CurrentUser() user: SafeUser) {
    return this.educationService.recordAttendance(dto, user);
  }

  @Get('hr/attendance')
  @RequireFeature('hr', 'staff_performance')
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
  @RequireFeature('hr')
  getPayrolls(
    @Query('month') month?: string,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getPayrolls(month, branch, user);
  }

  @Post('hr/payroll/generate')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @RequireFeature('hr')
  generatePayroll(
    @Body() dto: GeneratePayrollDto,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.generatePayroll(dto, branch, user);
  }

  @Patch('hr/payroll/:id/pay')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @RequireFeature('hr')
  paySalary(
    @Param('id') id: string,
    @Body() dto: PaySalaryDto,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.paySalary(id, dto, user);
  }

  @Delete('hr/employees/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('hr')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteHrEmployee(@Param('id') id: string, @CurrentUser() user?: SafeUser) {
    return this.educationService.deleteHrEmployee(id, user);
  }

  @Delete('hr/payroll/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @RequireFeature('hr')
  @HttpCode(HttpStatus.NO_CONTENT)
  deletePayrollRecord(@Param('id') id: string, @CurrentUser() user?: SafeUser) {
    return this.educationService.deletePayrollRecord(id, user);
  }

  // ==========================================================================
  // EXPENSES (Requirement 15)
  // ==========================================================================

  @Get('expenses')
  @RequireFeature('expenses')
  getExpenses(
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('branch') branch?: string,
    @CurrentUser() user?: SafeUser,
  ) {
    return this.educationService.getExpenses({ category, status, branch }, user);
  }

  @Post('expenses')
  @RequireFeature('expenses')
  @HttpCode(HttpStatus.CREATED)
  createExpense(@Body() dto: CreateExpenseDto, @CurrentUser() user: SafeUser) {
    return this.educationService.createExpense(dto, user);
  }

  @Patch('expenses/:id/approve')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('expenses')
  approveExpense(
    @Param('id') id: string,
    @Body() dto: ApproveExpenseDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.educationService.approveExpense(id, dto, user);
  }

  @Delete('expenses/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @RequireFeature('expenses')
  deleteExpense(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.educationService.deleteExpense(id, user);
  }
}
